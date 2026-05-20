import { Component, OnInit, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { PostService, Post } from '../../services/post.service';
import { LucideAngularModule, Hash, MessageCircle, Heart, Send, Bookmark, MoreVertical, X, Search } from 'lucide-angular';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

@Component({
  selector: 'app-trending-tags',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, FormsModule],
  templateUrl: './trending-tags.component.html',
  styleUrl: './trending-tags.component.css'
})
export class TrendingTagsComponent implements OnInit {
  tags: any[] = [];
  searchResults: any[] = [];
  tagPosts: Post[] = [];
  loading = false;

  currentPage = 0;
  pageSize = 20;
  isLoadingMore = false;
  hasMoreTags = true;

  HashIcon = Hash;
  MessageCircleIcon = MessageCircle;
  HeartIcon = Heart;
  SendIcon = Send;
  BookmarkIcon = Bookmark;
  MoreVerticalIcon = MoreVertical;
  SearchIcon = Search;
  XIcon = X;

  searchQuery = '';
  private searchSubject = new Subject<string>();

  constructor(private postService: PostService, private router: Router) {
    this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged()
    ).subscribe(query => {
      this.executeSearch(query);
    });
  }

  ngOnInit() {
    this.loadTags();
  }

  @HostListener('window:scroll', [])
  onScroll(): void {
    if (!this.hasMoreTags || this.loading || this.isLoadingMore) return;

    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const clientHeight = window.innerHeight || document.documentElement.clientHeight;
    const scrollHeight = document.documentElement.scrollHeight;

    if (scrollTop + clientHeight >= scrollHeight - 300) {
      this.loadTags(true);
    }
  }

  loadTags(isLoadMore = false) {
    if (isLoadMore) {
      if (!this.hasMoreTags || this.isLoadingMore) return;
      this.isLoadingMore = true;
      this.currentPage++;
    } else {
      this.loading = true;
      this.currentPage = 0;
      this.hasMoreTags = true;
      this.tags = [];
    }

    this.postService.getTrendingTags(this.currentPage, this.pageSize).subscribe({
      next: (data) => {
        const newTags = data || [];
        
        if (isLoadMore) {
          this.tags = [...this.tags, ...newTags];
          if (newTags.length < this.pageSize) {
            this.hasMoreTags = false;
          }
          this.isLoadingMore = false;
        } else {
          this.tags = newTags;
          if (newTags.length < this.pageSize) {
            this.hasMoreTags = false;
          }
          this.loading = false;
        }
      },
      error: () => {
        if (isLoadMore) this.isLoadingMore = false;
        else this.loading = false;
      }
    });
  }

  goToTag(tagName: string) {
    this.searchQuery = tagName;
    this.executeSearch(tagName);
  }

  onSearchInput() {
    this.searchSubject.next(this.searchQuery);
  }

  executeSearch(query: string) {
    const cleanQuery = query.trim().replace(/^#+/, '');
    if (!cleanQuery) {
      this.searchResults = [];
      return;
    }
    this.postService.findTags(cleanQuery).subscribe({
      next: (data: any) => {
        this.searchResults = data || [];
      },
      error: () => {
        this.searchResults = [];
      }
    });
  }
  
  selectTag(tagName: string) {
    // Remove # if present for the navigation
    const cleanTag = tagName.startsWith('#') ? tagName.substring(1) : tagName;
    this.router.navigate(['/tag', cleanTag]);
  }
  
  clearSearch() {
    this.searchQuery = '';
    this.searchResults = [];
  }
}
