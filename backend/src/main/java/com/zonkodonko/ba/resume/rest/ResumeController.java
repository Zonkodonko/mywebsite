package com.zonkodonko.ba.resume.rest;

import com.zonkodonko.ba.resume.Resume;
import com.zonkodonko.ba.resume.ResumeService;
import com.zonkodonko.ba.resume.data.Skill;
import com.zonkodonko.ba.resume.rest.dtos.incoming.CareerStepDto;
import com.zonkodonko.ba.resume.rest.dtos.outgoing.CareerStepClientDto;
import jakarta.validation.Valid;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.Collection;
import java.util.List;

@RestController
@RequestMapping("/resume")
class ResumeController {

	private final ResumeService resumeService;

	public ResumeController(ResumeService resumeService) {
		this.resumeService = resumeService;
	}

	@GetMapping
	public Resume getResume() {
		return resumeService.getResume();
	}

	@PostMapping("/skills")
	public void updateSkills(@RequestBody List<Skill> skills) {
		resumeService.updateSkills(skills);
	}

	@GetMapping("/skills")
	public Collection<Skill> getSkills() {
		return resumeService.getResume().getSkills();
	}

	/**
	 * Get the about me text of a language.
	 *
	 * @param lang language of the text
	 * @return the text, or 404 if none has been saved for this language yet
	 */
	@GetMapping(value = "/aboutme/{lang}", produces = MediaType.TEXT_PLAIN_VALUE)
	public ResponseEntity<String> getAboutMe(@PathVariable String lang) {
		return ResponseEntity.of(resumeService.getAboutMe(lang));
	}

	@PostMapping("/aboutme/{lang}")
	public void updateAboutMe(@PathVariable String lang, @RequestBody String aboutMe) {
		resumeService.updateAboutMe(lang,aboutMe);
	}

	@GetMapping("/career")
	public Collection<CareerStepClientDto> getCareer() {
		return resumeService.getCareer();
	}

	/**
	 * Create a new career step.
	 *
	 * @param careerStep career step to create
	 * @return id of the created career step
	 */
	@PostMapping("/career")
	public Long createCareerStep(@Valid @RequestBody CareerStepDto careerStep) {
		return resumeService.createCareerStep(careerStep);
	}

	/**
	 * Replace the data of an existing career step.
	 *
	 * @param id         id of the career step
	 * @param careerStep new data of the career step
	 */
	@PutMapping("/career/{id}")
	public void updateCareerStep(@PathVariable Long id, @Valid @RequestBody CareerStepDto careerStep) {
		resumeService.updateCareerStep(id, careerStep);
	}

	/**
	 * Delete a career step.
	 *
	 * @param id id of the career step
	 */
	@DeleteMapping("/career/{id}")
	public void deleteCareerStep(@PathVariable Long id) {
		resumeService.deleteCareerStep(id);
	}
}
