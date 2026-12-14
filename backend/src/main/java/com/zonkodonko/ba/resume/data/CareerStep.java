package com.zonkodonko.ba.resume.data;

import com.zonkodonko.ba.storage.LocalizedText;
import jakarta.annotation.Nullable;
import jakarta.persistence.*;
import jakarta.persistence.Entity;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;

/**
 * Step in career, e.g. a job or an apprenticeship.
 * <p>
 * Title and description are stored in all languages in one entity, like
 * {@link com.zonkodonko.ba.blog.data.topic.BlogTopic}.
 *
 * @author Z0nko
 * @version 15.12.2026
 */
@Entity
@Table(name = "career_steps")
public class CareerStep implements com.zonkodonko.ba.storage.Entity<Long> {

	@Id
	@GeneratedValue(strategy = GenerationType.SEQUENCE)
	private Long id;

	@JdbcTypeCode(SqlTypes.JSON)
	@Column(columnDefinition = "jsonb", nullable = false)
	private LocalizedText title;

	/**
	 * Bullet points per language code.
	 */
	@JdbcTypeCode(SqlTypes.JSON)
	@Column(columnDefinition = "jsonb", nullable = false)
	private Map<String, List<String>> description = new HashMap<>();

	/**
	 * Start of the step as epoch milliseconds.
	 */
	@Column(name = "date_from", nullable = false)
	private Long from;

	/**
	 * End of the step as epoch milliseconds, {@code null} for the current position.
	 */
	@Nullable
	@Column(name = "date_to")
	private Long to;

	public CareerStep() {
	}

	public CareerStep(Long id, LocalizedText title, Map<String, List<String>> description, Long from, Long to) {
		this.id = id;
		this.title = title;
		this.description = description;
		this.from = from;
		this.to = to;
	}

	@Override
	public Long getId() {
		return id;
	}

	public LocalizedText getTitle() {
		return title;
	}

	public Map<String, List<String>> getDescription() {
		return description;
	}

	public Long getFrom() {
		return from;
	}

	@Nullable
	public Long getTo() {
		return to;
	}

	@Override
	public boolean equals(Object obj) {
		if (obj == this) return true;
		if (obj == null || obj.getClass() != this.getClass()) return false;
		var that = (CareerStep) obj;
		return Objects.equals(this.id, that.id) &&
				Objects.equals(this.title, that.title) &&
				Objects.equals(this.description, that.description) &&
				Objects.equals(this.from, that.from) &&
				Objects.equals(this.to, that.to);
	}

	@Override
	public int hashCode() {
		return Objects.hash(id, title, description, from, to);
	}

	@Override
	public String toString() {
		return "CareerStep[" +
				"id=" + id + ", " +
				"title=" + (title != null ? title.getTranslations() : "null") + ", " +
				"from=" + from + ", " +
				"to=" + to + ']';
	}

	public static Builder builder() {
		return new Builder();
	}

	public static class Builder {
		private Long id;
		private LocalizedText title;
		private Map<String, List<String>> description = new HashMap<>();
		private Long from;
		private Long to;

		private Builder() {
		}

		public Builder setId(Long id) {
			this.id = id;
			return this;
		}

		public Builder setTitle(LocalizedText title) {
			this.title = title;
			return this;
		}

		public Builder setDescription(Map<String, List<String>> description) {
			this.description = description;
			return this;
		}

		public Builder setFrom(Long from) {
			this.from = from;
			return this;
		}

		public Builder setTo(Long to) {
			this.to = to;
			return this;
		}

		public CareerStep build() {
			return new CareerStep(id, title, description, from, to);
		}
	}
}
