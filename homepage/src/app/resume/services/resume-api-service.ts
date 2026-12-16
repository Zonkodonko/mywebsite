import { Injectable } from '@angular/core';
import {HttpClient} from '@angular/common/http';
import {CareerStepRaw, NewCareerStep, Skill} from '../data/ResumeData';
import environment from '../../../environment';
import {Observable} from 'rxjs';
import {AuthenticationService} from '../../authentication/authentication.service';
import {TranslateService} from '@ngx-translate/core';

@Injectable({
  providedIn: 'root'
})
export class ResumeApiService {

  private readonly url = `${environment.backendUrl}/resume`

  constructor(private http: HttpClient, private authService: AuthenticationService, private langService: TranslateService) {
  }

  fetchResume(): Observable<any> {
    return this.http.get(`${this.url}`,{headers:{"Accept-Language": this.langService.getCurrentLang()}});
  }

  /**
   * Save skillset to backend. (update, create and delete)
   * @param skillset to save
   */
  updateSkillset(skillset: Skill[]): Observable<any> {
    return this.http.post(`${this.url}/skills`, skillset, {headers: this.authService.getAuthHeaders()});
  }

  fetchSkillset(): Observable<Skill[]> {
    return this.http.get<Skill[]>(`${this.url}/skills`);
  }

  /**
   * Fetch the about me text stored in backend.
   * @param lang language of the text
   * @returns the text; fails with 404 if none has been saved for this language yet
   */
  fetchAboutMe(lang: string): Observable<string> {
    return this.http.get(`${this.url}/aboutme/${lang}`, {responseType: 'text'});
  }

  updateAboutMe(aboutMe: string, lang: string) {
    return this.http.post(`${this.url}/aboutme/${lang}`, aboutMe, {headers: this.authService.getAuthHeaders()});
  }

  /**
   * Fetch all career steps stored in backend.
   * @returns career steps sorted by start date, oldest first
   */
  fetchCareer(): Observable<CareerStepRaw[]> {
    return this.http.get<CareerStepRaw[]>(`${this.url}/career`);
  }

  /**
   * Create a new career step.
   * @param careerStep to create
   * @returns id of the created career step
   */
  createCareerStep(careerStep: NewCareerStep): Observable<number> {
    return this.http.post<number>(`${this.url}/career`, careerStep, {headers: this.authService.getAuthHeaders()});
  }

  /**
   * Replace the data of an existing career step.
   * @param id of the career step
   * @param careerStep new data of the career step
   */
  updateCareerStep(id: number, careerStep: NewCareerStep): Observable<any> {
    return this.http.put(`${this.url}/career/${id}`, careerStep, {headers: this.authService.getAuthHeaders()});
  }

  /**
   * Delete a career step.
   * @param id of the career step
   */
  deleteCareerStep(id: number): Observable<any> {
    return this.http.delete(`${this.url}/career/${id}`, {headers: this.authService.getAuthHeaders()});
  }

}
