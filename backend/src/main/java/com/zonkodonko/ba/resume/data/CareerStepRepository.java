package com.zonkodonko.ba.resume.data;

import org.springframework.data.repository.CrudRepository;

import java.util.List;

/**
 * Repository for {@link CareerStep}.
 */
public interface CareerStepRepository extends CrudRepository<CareerStep, Long> {

	/**
	 * Get all career steps.
	 *
	 * @return career steps sorted by start date, oldest first
	 */
	List<CareerStep> findAllByOrderByFromAsc();
}
