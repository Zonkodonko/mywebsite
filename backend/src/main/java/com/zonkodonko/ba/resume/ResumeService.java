package com.zonkodonko.ba.resume;

import com.zonkodonko.ba.resume.data.CareerStep;
import com.zonkodonko.ba.resume.data.Skill;
import com.zonkodonko.ba.resume.rest.dtos.incoming.CareerStepDto;
import com.zonkodonko.ba.resume.rest.dtos.outgoing.CareerStepClientDto;
import jakarta.validation.constraints.NotNull;

import java.util.Collection;
import java.util.Optional;

public interface ResumeService {

	Resume getResume();

	void updateSkills(Collection<Skill> skills);

	void updateCareer(Collection<CareerStep> skills);

	void updateAboutMe(String lang, String aboutMe);

	/**
	 * Get the about me text of a language.
	 *
	 * @param lang language of the text; unsupported languages fall back to English
	 * @return the text, or empty if none has been saved for this language yet
	 */
	Optional<String> getAboutMe(String lang);

	/**
	 * Get all career steps.
	 *
	 * @return career steps sorted by start date, oldest first
	 */
	Collection<CareerStepClientDto> getCareer();

	/**
	 * Create a new career step.
	 *
	 * @param careerStep career step to create
	 * @return id of the created career step
	 */
	Long createCareerStep(@NotNull CareerStepDto careerStep);

	/**
	 * Replace the data of an existing career step.
	 *
	 * @param id         id of the career step
	 * @param careerStep new data of the career step
	 */
	void updateCareerStep(@NotNull Long id, @NotNull CareerStepDto careerStep);

	/**
	 * Delete a career step.
	 *
	 * @param id id of the career step
	 */
	void deleteCareerStep(@NotNull Long id);
}
