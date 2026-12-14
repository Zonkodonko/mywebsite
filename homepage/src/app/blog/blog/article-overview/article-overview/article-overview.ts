import {Component, DestroyRef, inject, Input, OnInit} from '@angular/core';
import {takeUntilDestroyed} from '@angular/core/rxjs-interop';
import {marked} from 'marked';
import environment from '../../../../../environment';
import {BlogService} from '../../../services/blog-service';
import {TranslateService} from '@ngx-translate/core';
import {
  ArticleCreationData,
  ArticleWithoutContent,
  ArticleWithoutContentRaw,
  EditArticle,
  Topic,
  TopicRaw
} from '../../../data/BlogTypes';
import {AuthenticationService} from '../../../../authentication/authentication.service';
import {ArticleDialog} from '../../../article-dialog/article-dialog';
import {NgbModal} from '@ng-bootstrap/ng-bootstrap';
import {ConfirmDialog} from '../../../../shared/components/confirm-dialog/confirm-dialog';
import {findAndDelete} from '../../../../shared/utils/utils';
import {ArticleApi} from '../../../services/article-service/article-api';

@Component({
  selector: 'app-article-overview',
  standalone: false,
  templateUrl: './article-overview.html',
  styleUrl: './article-overview.scss'
})
export class ArticleOverview implements OnInit{

  private _topicId: string = "";
  private topicRaw?: TopicRaw;
  public topic: Topic = {
    id: "",
    title: "Loading...",
    description: " Loading...",
    image: ""
  }
  public articlesRaw: ArticleWithoutContentRaw[] = [];
  public articlesDisplay: ArticleWithoutContent[] = [];
  private creating?: ArticleCreationData;
  private readonly destroyRef = inject(DestroyRef);

  constructor(private blogService: BlogService,
              private langService: TranslateService,
              private authService: AuthenticationService,
              private modalService: NgbModal,
              private articleService: ArticleApi) {
  }

  @Input()
  set topicId(id: string) {
    this._topicId = id;
    this.blogService.getFullTopic(id).subscribe(
      blog => {
        this.topicRaw = blog.topic;
        this.updateTopicTexts();
        this.articlesRaw = blog.articles;
        this.updateArticles();
      }
    );
  }

  ngOnInit(): void {
    // Without unsubscribing, every visited topic left a subscriber behind (memory leak)
    this.langService.onLangChange.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.updateTopicTexts();
      this.updateArticles();
    })
  }

  private updateTopicTexts() {
    if (this.topicRaw == undefined) {
      return;
    }
    const lang = this.langService.getCurrentLang();
    this.topic = {
      ...this.topicRaw,
      title: this.topicRaw.title[lang],
      description: marked.parse(this.topicRaw.description[lang] ?? '', {async: false}),
      image: `${environment.backendUrl}/images/topic/${this._topicId}`
    }
  }

  updateArticles() {
    const lang = this.langService.getCurrentLang();
    this.articlesDisplay = this.articlesRaw.map(raw => {
      return {
        ...raw,
        title: raw.title[lang],
        description: raw.description[lang],
        topic: this.topic.id,
        id: Number(raw.id)
      }
    })
      .sort((a, b) => b.created - a.created);
  }

  get isLoggedIn() {
    return this.authService.isLoggedIn;
  }


  deleteArticle(id: number) {
    this.modalService.open(ConfirmDialog, {centered: true, size: 'sm'}).closed.subscribe(confirm => {
      this.articleService.deleteArticle(id).subscribe(() => {
        findAndDelete(this.articlesRaw, a => a.id === id);
        this.updateArticles();
      });
    })
  }

  public openArticleDialog(id: number | undefined = undefined) {
    const modalRef = this.modalService.open(ArticleDialog, {centered: true, size: 'lg', backdrop: 'static'});
    if (id !== undefined) {
      this.articleService.getArticle(id).subscribe(article => {
        modalRef.componentInstance.article = article;
      });
    } else {
      if (this.creating !== undefined) {
        modalRef.componentInstance.article = this.creating;
      }
    }

    modalRef.closed.subscribe((result: ArticleCreationData | EditArticle) => {
      const newArticle = {topic: this._topicId, ...result};
      if (id !== undefined) {
        this.articleService.updateArticle({id: id, ...newArticle}).subscribe(() => {
          Object.assign(this.articlesRaw.find(a => a.id == id)!, {lastChange: Date.now(), ...newArticle});
          this.updateArticles();
        });
      } else {
        this.articleService.createArticle(newArticle).subscribe(id => {
            this.articlesRaw.push({
              id: Number(id),
              lastChange: Date.now(),
              created: Date.now(),
              ...newArticle
            });
            this.updateArticles();
            this.creating = undefined;
          },
          error => {
            const {images, ...data} = result;
            this.creating = data as ArticleCreationData;
          })
      }
    })
  }
}
