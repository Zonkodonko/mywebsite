package com.zonkodonko.ba.resume.rest.dtos.outgoing;

import java.util.List;
import java.util.Map;

/**
 * Career step data transfer object to send to client.
 *
 * @param id          career step id
 * @param title       title per language code
 * @param description bullet points per language code
 * @param from        start as epoch milliseconds
 * @param to          end as epoch milliseconds, {@code null} for the current position
 */
public record CareerStepClientDto(Long id, Map<String, String> title, Map<String, List<String>> description, Long from, Long to) {
}
