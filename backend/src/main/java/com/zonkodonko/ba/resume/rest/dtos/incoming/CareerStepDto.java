package com.zonkodonko.ba.resume.rest.dtos.incoming;

import jakarta.validation.constraints.NotEmpty;
import jakarta.validation.constraints.NotNull;

import java.util.List;
import java.util.Map;

/**
 * Contains career step data to create a new career step.
 *
 * @param title       title per language code
 * @param description bullet points per language code
 * @param from        start as epoch milliseconds
 * @param to          end as epoch milliseconds, {@code null} for the current position
 * @author Z0nko
 * @version 15.12.2026
 */
public record CareerStepDto(
		@NotEmpty Map<String, String> title,
		@NotNull Map<String, List<String>> description,
		@NotNull Long from,
		Long to) {
}
