import {Component, DestroyRef, inject, Input, OnInit} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {AuthenticationService} from '../../authentication/authentication.service';
import {Skill} from '../data/ResumeData';
import {ResumeApiService} from '../services/resume-api-service';

type Category = { cat: string, skills: Skill[] };

const CATEGORY_ORDER = [
  'programminglanguages',
  'backend',
  'web',
  'databases',
  'devops',
  'devtools',
  'os',
  'other',
];

@Component({
  selector: 'app-skill-overview',
  standalone: false,
  templateUrl: './skill-overview.component.html',
  styleUrl: './skill-overview.component.scss'
})
export class SkillOverviewComponent implements OnInit {

  static readonly MODE_KEY = "skillEditMode";

  public isEditMode = false;

  public sortedCategories: Category[] = CATEGORY_ORDER.map(cat => ({cat, skills: []}));

  /**
   * All currently displayed skills (including newly added ones).
   * Skills are tracked by object reference, NOT by `id`: the local fallback
   * data (resources/resume.ts) has no ids. A map keyed by `id` collapsed all
   * skills onto the key `undefined`, so only a single skill was left.
   */
  private _skills: Skill[] = [];

  /** Untouched copy used to reset (cancel / error while saving). */
  private originalSkills: Skill[] = [];

  private readonly destroyRef = inject(DestroyRef);

  constructor(private authenticationService: AuthenticationService, private resumeService: ResumeApiService) {
  }

  ngOnInit(): void {
    this.isEditMode = this.isLoggedIn && sessionStorage.getItem(SkillOverviewComponent.MODE_KEY) == 'true';
    this.authenticationService.logoutEvent
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.setEditMode(false);
        this.applySkills(this.originalSkills);
      });
  }

  @Input()
  public set skills(skills: Skill[] | undefined) {
    // Copies, so edits don't mutate the input data and a reset stays possible
    this.originalSkills = (skills ?? []).map(s => ({...s}));
    this.applySkills(this.originalSkills);
  }

  /**
   * Distributes the skills into the categories (in a fixed order) and sorts
   * them by level, descending, within each category.
   */
  private applySkills(skills: Skill[]) {
    this._skills = skills.map(s => ({...s}));
    const byCategory = new Map<string, Skill[]>(CATEGORY_ORDER.map(cat => [cat, []]));
    for (const skill of this._skills) {
      // Unknown categories go to "other" instead of silently disappearing
      (byCategory.get(skill.category) ?? byCategory.get('other')!).push(skill);
    }
    this.sortedCategories = CATEGORY_ORDER.map(cat => ({
      cat,
      skills: byCategory.get(cat)!.sort((a, b) => b.level - a.level || a.name.localeCompare(b.name))
    }));
  }

  private setEditMode(value: boolean) {
    this.isEditMode = value;
    sessionStorage.setItem(SkillOverviewComponent.MODE_KEY, String(value));
  }

  toggleEditMode() {
    if (!this.isEditMode) {
      this.setEditMode(true);
      return;
    }
    const skills = this.collectSkillsToSave();
    this.resumeService.updateSkillset(skills).subscribe({
      complete: () => {
        this.setEditMode(false);
        this.skills = skills;
        // Reload, so newly created skills get the ids assigned by backend
        this.resumeService.fetchSkillset().subscribe(saved => this.skills = saved);
      },
      error: () => {
        this.setEditMode(false);
        this.applySkills(this.originalSkills);
      }
    });
  }

  get isLoggedIn() {
    return this.authenticationService.isLoggedIn;
  }

  collectSkillsToSave(): Skill[] {
    return this._skills.filter(s => s.name != null && s.name.trim().length > 0);
  }

  updateSkillLevel(skill: Skill, level: number) {
    if (this.isEditMode) {
      skill.level = level;
    }
  }

  deleteSkill(skill: Skill) {
    if (!this.isEditMode) {
      return;
    }
    this.removeFrom(this._skills, skill);
    const cat = this.sortedCategories.find(c => c.skills.includes(skill));
    if (cat) {
      this.removeFrom(cat.skills, skill);
    }
  }

  /**
   * Add pending skill for category
   * @param category of skill
   */
  addSkill(category: string) {
    const newSkill: Skill = {id: undefined, name: "", level: 0, category: category, description: ""};
    this._skills.push(newSkill);
    this.sortedCategories.find(c => c.cat === category)!.skills.push(newSkill);
  }

  private removeFrom(list: Skill[], skill: Skill) {
    const i = list.indexOf(skill);
    if (i >= 0) {
      list.splice(i, 1);
    }
  }
}
