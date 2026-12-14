import {Component} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {AbstractControl, FormControl, FormGroup, ValidationErrors, ValidatorFn, Validators} from '@angular/forms';
import {NgbActiveModal} from '@ng-bootstrap/ng-bootstrap';
import {NewCareerStep} from '../data/ResumeData';

const LANGUAGES = ['de', 'en'];

/**
 * Requires an end date unless the step is the current position, and checks that
 * the end is not before the start.
 */
const periodValidator: ValidatorFn = (group: AbstractControl): ValidationErrors | null => {
  const {from, to, ongoing} = group.value;
  if (ongoing) {
    return null;
  }
  if (!to) {
    return {toRequired: true};
  }
  // "YYYY-MM" strings compare in chronological order
  return from && to < from ? {invalidPeriod: true} : null;
};

/**
 * Dialog to create or edit a career step. Closes with a {@link NewCareerStep}.
 */
@Component({
  selector: 'app-career-dialog',
  standalone: false,
  templateUrl: './career-dialog.html',
  styleUrl: './career-dialog.scss'
})
export class CareerDialog {

  public readonly languages = LANGUAGES;

  /** Whether an existing career step is edited instead of a new one created. */
  public isEdit = false;

  public readonly form = new FormGroup({
    title: new FormGroup(Object.fromEntries(LANGUAGES.map(lang => [lang, new FormControl('', Validators.required)]))),
    // One bullet point per line
    description: new FormGroup(Object.fromEntries(LANGUAGES.map(lang => [lang, new FormControl('', Validators.required)]))),
    period: new FormGroup({
      // Values of <input type="month">: "YYYY-MM"
      from: new FormControl('', Validators.required),
      to: new FormControl(''),
      ongoing: new FormControl(false)
    }, periodValidator)
  });

  constructor(private modal: NgbActiveModal) {
    // The current position has no end date
    const {ongoing, to} = this.form.controls.period.controls;
    ongoing.valueChanges.pipe(takeUntilDestroyed()).subscribe(isOngoing => {
      if (isOngoing) {
        to.disable();
      } else {
        to.enable();
      }
    });
  }

  get titleControlGroup(): FormGroup {
    return this.form.controls.title;
  }

  get descriptionControlGroup(): FormGroup {
    return this.form.controls.description;
  }

  get periodControlGroup(): FormGroup {
    return this.form.controls.period;
  }

  /**
   * Prefill the form with an existing career step or one whose saving failed.
   * @param careerStep to show in the form
   * @param isEdit whether an existing career step is edited
   */
  public setData(careerStep: NewCareerStep, isEdit: boolean) {
    this.isEdit = isEdit;
    this.form.patchValue({
      title: careerStep.title,
      description: Object.fromEntries(Object.entries(careerStep.description).map(([lang, bullets]) => [lang, bullets.join('\n')])),
      period: {
        from: timestampToMonth(careerStep.from),
        to: careerStep.to == null ? '' : timestampToMonth(careerStep.to),
        ongoing: careerStep.to == null
      }
    });
  }

  save(): void {
    const {title, description, period} = this.form.getRawValue();
    const careerStep: NewCareerStep = {
      title: title as { [language: string]: string },
      description: Object.fromEntries(Object.entries(description).map(([lang, text]) => [lang, toBullets(text ?? '')])),
      from: monthToTimestamp(period.from!),
      to: period.ongoing ? null : monthToTimestamp(period.to!)
    };
    this.modal.close(careerStep);
  }

  cancel(): void {
    this.modal.dismiss();
  }
}

/**
 * Splits text into bullet points: one per line, empty lines are skipped.
 */
function toBullets(text: string): string[] {
  return text.split('\n').map(line => line.trim()).filter(line => line.length > 0);
}

/**
 * Converts the value of a month input ("YYYY-MM") to the first day of that month
 * as epoch milliseconds (UTC).
 */
function monthToTimestamp(month: string): number {
  const [year, monthNumber] = month.split('-').map(Number);
  return Date.UTC(year, monthNumber - 1, 1);
}

/**
 * Converts epoch milliseconds to the value of a month input ("YYYY-MM", UTC).
 */
function timestampToMonth(timestamp: number): string {
  return new Date(timestamp).toISOString().substring(0, 7);
}
