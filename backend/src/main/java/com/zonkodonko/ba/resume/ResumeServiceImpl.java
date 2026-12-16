package com.zonkodonko.ba.resume;

import com.zonkodonko.ba.resume.data.CareerStep;
import com.zonkodonko.ba.resume.data.CareerStepRepository;
import com.zonkodonko.ba.resume.rest.dtos.incoming.CareerStepDto;
import com.zonkodonko.ba.resume.rest.dtos.outgoing.CareerStepClientDto;
import com.zonkodonko.ba.storage.LocalizedText;
import com.zonkodonko.ba.storage.Entity;
import com.zonkodonko.ba.resume.data.Skill;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import jakarta.persistence.criteria.CriteriaDelete;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.i18n.LocaleContextHolder;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;
import java.util.Optional;
import java.util.Set;

/**
 * Service to manage resume data.
 *
 * @author Z0nko
 * @version 29.08.2025
 */
@Service
public class ResumeServiceImpl implements ResumeService{

	/** Languages an about me text can be stored in. */
	private static final Set<String> ABOUT_ME_LANGUAGES = Set.of(Locale.GERMAN.getLanguage(), Locale.ENGLISH.getLanguage());

	@PersistenceContext
	private EntityManager entityManager;

	private String dataFolder = "data";

	private final CareerStepRepository careerStepRepository;

	public ResumeServiceImpl(@Value("${data.folder:data}") String dataFolder, CareerStepRepository careerStepRepository) {
		this.dataFolder = dataFolder;
		this.careerStepRepository = careerStepRepository;
	}

	@Transactional(readOnly = true)
	@Override
	public Resume getResume() {
		Collection<Skill> skills = entityManager.createQuery("SELECT s FROM Skill s", Skill.class).getResultList();
		Resume.Builder builder = Resume.builder();
		builder.setAboutMe(readAboutMe(aboutMeLanguage(LocaleContextHolder.getLocale().getLanguage())));
		builder.setSkills(skills);
		return builder.build();
	}

	@Transactional
	@Override
	public void updateSkills(Collection<Skill> skills) {
		updateAndDelete(skills, Skill.class);
	}

	@Transactional
	@Override
	public void updateCareer(Collection<CareerStep> careerSteps) {
		updateAndDelete(careerSteps, CareerStep.class);

	}

	@Override
	public void updateAboutMe(String lang, String aboutMe) {
		Path file = aboutMeFile(lang);
		try {
			Files.createDirectories(file.getParent());
			Files.writeString(file, aboutMe, StandardCharsets.UTF_8);
		} catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	@Override
	public Optional<String> getAboutMe(String lang) {
		return Optional.ofNullable(readAboutMe(aboutMeLanguage(lang)));
	}

	@Transactional(readOnly = true)
	@Override
	public Collection<CareerStepClientDto> getCareer() {
		return careerStepRepository.findAllByOrderByFromAsc().stream().map(this::toDto).toList();
	}

	@Transactional
	@Override
	public Long createCareerStep(CareerStepDto careerStep) {
		Objects.requireNonNull(careerStep);
		return careerStepRepository.save(toEntity(null, careerStep)).getId();
	}

	@Transactional
	@Override
	public void updateCareerStep(Long id, CareerStepDto careerStep) {
		Objects.requireNonNull(id);
		Objects.requireNonNull(careerStep);
		requireCareerStepExists(id);
		careerStepRepository.save(toEntity(id, careerStep));
	}

	@Transactional
	@Override
	public void deleteCareerStep(Long id) {
		Objects.requireNonNull(id);
		requireCareerStepExists(id);
		careerStepRepository.deleteById(id);
	}

	/**
	 * @param id id of a career step
	 * @throws ResponseStatusException with status 404 if there is no career step with this id
	 */
	private void requireCareerStepExists(Long id) {
		if (!careerStepRepository.existsById(id)) {
			throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Career step " + id + " not found");
		}
	}

	/**
	 * Create the entity for a career step.
	 *
	 * @param id         id of an existing career step, {@code null} for a new one
	 * @param careerStep data of the career step
	 * @return entity
	 * @throws ResponseStatusException with status 400 if the end is before the start
	 */
	private static CareerStep toEntity(Long id, CareerStepDto careerStep) {
		if (careerStep.to() != null && careerStep.to() < careerStep.from()) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "End of career step is before its start");
		}
		return CareerStep.builder()
				.setId(id)
				.setTitle(new LocalizedText(new HashMap<>(careerStep.title())))
				.setDescription(withoutBlankBullets(careerStep.description()))
				.setFrom(careerStep.from())
				.setTo(careerStep.to())
				.build();
	}

	/**
	 * Remove empty bullet points, e.g. from empty lines in the input.
	 *
	 * @param description bullet points per language code
	 * @return copy without blank bullet points, with trimmed text
	 */
	private static Map<String, List<String>> withoutBlankBullets(Map<String, List<String>> description) {
		Map<String, List<String>> result = new HashMap<>();
		description.forEach((lang, bullets) -> result.put(lang, bullets == null ? List.of() :
				bullets.stream().filter(Objects::nonNull).map(String::trim).filter(b -> !b.isEmpty()).toList()));
		return result;
	}

	private CareerStepClientDto toDto(CareerStep step) {
		return new CareerStepClientDto(
				step.getId(),
				step.getTitle().getTranslations(),
				step.getDescription(),
				step.getFrom(),
				step.getTo()
		);
	}

	/**
	 * Read the about me text of a language.
	 *
	 * @param lang language of the text
	 * @return the text, or {@code null} if none has been saved for this language yet
	 */
	private String readAboutMe(String lang) {
		Path file = aboutMeFile(lang);
		if (!Files.exists(file)) {
			return null;
		}
		try {
			return Files.readString(file, StandardCharsets.UTF_8);
		} catch (IOException e) {
			throw new UncheckedIOException(e);
		}
	}

	/**
	 * Resolve the file the about me text of a language is stored in.
	 *
	 * @param lang language of the text
	 * @return path of the file inside the data folder
	 * @throws ResponseStatusException 400 if the language is not supported. The
	 *                                 language is part of the file name, so it must
	 *                                 never be taken over unchecked.
	 */
	private Path aboutMeFile(String lang) {
		if (!ABOUT_ME_LANGUAGES.contains(lang)) {
			throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Unsupported language: " + lang);
		}
		return Path.of(dataFolder, "aboutme." + lang + ".txt");
	}

	/**
	 * Map any language to one the about me text exists in.
	 *
	 * @param lang requested language
	 * @return the language if supported, English otherwise
	 */
	private static String aboutMeLanguage(String lang) {
		return ABOUT_ME_LANGUAGES.contains(lang) ? lang : Locale.ENGLISH.getLanguage();
	}

	private void updateAndDelete(Collection<? extends Entity<Long>> entities, Class entityClass) {
		List<Entity<?>> newEntities = new ArrayList<>();
		List<Entity<?>> entitiesToUpdate = new ArrayList<>();

		for (Entity<?> entity : entities) {
			if(entity.getId() == null) {
				newEntities.add(entity);
			} else {
				entitiesToUpdate.add(entity);
			}
		}
		newEntities.forEach(entityManager::persist);
		entitiesToUpdate.forEach(entityManager::merge);
		Collection<Long> ids = entities.stream().map(Entity::getId).toList();
		CriteriaDelete<?> delete = entityManager.getCriteriaBuilder().createCriteriaDelete(entityClass);
		delete.where(delete.from(entityClass).get("id").in(ids).not());
		entityManager.createQuery(delete).executeUpdate();
	}
}
