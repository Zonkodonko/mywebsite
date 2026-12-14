import {Component, DestroyRef, inject, Inject, Input, LOCALE_ID, OnInit} from '@angular/core';
import {DatePipe} from '@angular/common';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {TranslateService} from '@ngx-translate/core';
import {NgbModal} from '@ng-bootstrap/ng-bootstrap';
import {Career, CareerStepRaw, NewCareerStep} from '../data/ResumeData';
import {ResumeApiService} from '../services/resume-api-service';
import {AuthenticationService} from '../../authentication/authentication.service';
import {CareerDialog} from '../career-dialog/career-dialog';
import {ConfirmDialog} from '../../shared/components/confirm-dialog/confirm-dialog';

@Component({
  selector: 'app-career-component',
  standalone: false,
  templateUrl: './career-component.html',
  styleUrl: './career-component.scss'
})
export class CareerComponent implements OnInit {

  /** Career steps shown on the page: those stored in backend, otherwise the given ones. */
  public displayedCareer: Career = [];

  /** Career steps from the input (local resume data in the current language). */
  private _career: Career = [];

  /** Career steps stored in backend, with texts in all languages. */
  private storedCareer: CareerStepRaw[] = [];

  /**
   * Last career step whose saving failed, to prefill the dialog when it is opened
   * again for the same career step (`id` is undefined for a new one).
   */
  private failedCareerStep?: { id?: number, data: NewCareerStep };

  private readonly destroyRef = inject(DestroyRef);

  constructor(private datePipe: DatePipe,
              @Inject(LOCALE_ID) public locale: string,
              private resumeService: ResumeApiService,
              private authService: AuthenticationService,
              private langService: TranslateService,
              private modalService: NgbModal) {
  }

  @Input()
  public set career(career: Career | undefined) {
    this._career = career ?? [];
    this.updateDisplayedCareer();
  }

  ngOnInit(): void {
    this.resumeService.fetchCareer().subscribe(careerSteps => {
      this.storedCareer = careerSteps;
      this.updateDisplayedCareer();
    });
    this.langService.onLangChange
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.updateDisplayedCareer());
  }

  get isLoggedIn() {
    return this.authService.isLoggedIn;
  }

  dateFormat(timestamp: number) {
    return this.datePipe.transform(timestamp, 'MMM y', '+0100', this.locale);
  }

  /**
   * Open the dialog to create a new career step or to edit a stored one, and save
   * the result in backend.
   * @param id of the stored career step to edit, undefined to create a new one
   */
  openCareerDialog(id?: number) {
    const modalRef = this.modalService.open(CareerDialog, {centered: true, size: 'lg', backdrop: 'static'});
    const dialog = modalRef.componentInstance as CareerDialog;
    if (this.failedCareerStep && this.failedCareerStep.id === id) {
      dialog.setData(this.failedCareerStep.data, id !== undefined);
    } else if (id !== undefined) {
      const {id: _, ...stored} = this.storedCareer.find(step => step.id === id)!;
      dialog.setData(stored, true);
    }
    modalRef.closed.subscribe((careerStep: NewCareerStep) => {
      const request = id === undefined
        ? this.resumeService.createCareerStep(careerStep)
        : this.resumeService.updateCareerStep(id, careerStep);
      request.subscribe({
        next: newId => {
          this.failedCareerStep = undefined;
          this.storedCareer = id === undefined
            ? [...this.storedCareer, {id: newId, ...careerStep}]
            : this.storedCareer.map(step => step.id === id ? {id, ...careerStep} : step);
          this.updateDisplayedCareer();
        },
        error: error => {
          console.error('Failed to save career step', error);
          this.failedCareerStep = {id, data: careerStep};
        }
      });
    });
  }

  /**
   * Delete a stored career step after the user confirmed it.
   * @param id of the career step
   */
  deleteCareerStep(id: number) {
    this.modalService.open(ConfirmDialog, {centered: true, size: 'sm'}).closed.subscribe(() => {
      this.resumeService.deleteCareerStep(id).subscribe({
        next: () => {
          this.storedCareer = this.storedCareer.filter(step => step.id !== id);
          this.updateDisplayedCareer();
        },
        error: error => console.error('Failed to delete career step', error)
      });
    });
  }

  /**
   * Shows the career steps stored in backend in the current language, sorted by
   * start date, oldest first. The given career steps (local resume data) are only
   * a fallback while backend has none or cannot be reached.
   */
  private updateDisplayedCareer() {
    const lang = this.langService.getCurrentLang();
    const stored: Career = this.storedCareer.map(step => ({
      id: step.id,
      title: step.title[lang] ?? step.title['de'],
      description: step.description[lang] ?? step.description['de'] ?? [],
      from: step.from,
      to: step.to ?? undefined
    }));
    this.displayedCareer = [...(stored.length > 0 ? stored : this._career)].sort((a, b) => a.from - b.from);
  }
}
