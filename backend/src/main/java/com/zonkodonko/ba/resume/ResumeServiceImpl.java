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

import java.io.BufferedWriter;
import java.io.File;
import java.io.FileWriter;
import java.io.IOException;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Objects;

/**
 * Service to manage resume data.
 *
 * @author Z0nko
 * @version 29.08.2025
 */
@Service
public class ResumeServiceImpl implements ResumeService{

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
		Locale locale = LocaleContextHolder.getLocale();
		if(!Locale.GERMAN.getLanguage().equals(locale.getLanguage())) {
			locale = Locale.ENGLISH;
		}
		builder.setAboutMe(readAboutMe(locale.getLanguage()));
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
		File dataFolder = new File("data");
		if(!dataFolder.exists()) {
			dataFolder.mkdir();
		}
		File file = new File("data/aboutme."+lang+".txt");
		try {
			BufferedWriter writer = new BufferedWriter(new FileWriter(file));
			writer.write(aboutMe);
			writer.close();
		} catch (IOException e) {
			throw new RuntimeException(e);
		}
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

	private String readAboutMe(String lang) {
		File file = new File("data/aboutme."+lang+".txt");
		if(!file.exists()) {
			throw new IllegalStateException("About me file for language "+lang+" not found");
		}
		try {
			return Files.readString(file.toPath());
		} catch (IOException e) {
			throw new RuntimeException(e);
		}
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
