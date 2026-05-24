import { Component, OnInit, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { forkJoin, of, Subject } from 'rxjs';
import { catchError, filter, debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { PostService, Post } from '../../services/post.service';
import { UserService } from '../../services/user.service';
import { LucideAngularModule, Image, Video, BarChart2, Smile, MoreVertical, Heart, MessageCircle, Send, Bookmark, MapPin, Map, Hash } from 'lucide-angular';
import * as L from 'leaflet';

@Component({
  selector: 'app-feed',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive, LucideAngularModule],
  templateUrl: './feed.component.html',
  styleUrl: './feed.component.css'
})
export class FeedComponent implements OnInit {
  posts: Post[] = [];
  loading = true;
  error = '';
  toast = '';
  toastColor = '#10b981';

  currentPage = 0;
  pageSize = 10;
  isLoadingMore = false;
  hasMorePosts = true;

  // Icons
  MoreVerticalIcon = MoreVertical;
  HeartIcon = Heart;
  MessageCircleIcon = MessageCircle;
  BookmarkIcon = Bookmark;
  MapPinIcon = MapPin;
  HashIcon = Hash;

  // Create Post State
  newPostTitle = '';
  newPostImageUrl = '';
  showImageInput = false;
  selectedTags: string[] = [];
  showTagInput = false;
  tagInput = '';
  tagRecommendations: any[] = [];

  get currentUser() { return this.userService.currentUser; }

  constructor(
    private route: ActivatedRoute,
    private postService: PostService,
    public userService: UserService,
    private router: Router,
    private http: HttpClient
  ) { }

  ngOnInit() {
    this.loadProfile();
    // Subscribe to URL changes to reload feed
    this.route.url.subscribe(() => {
      this.loadFeed();
    });
  }

  @HostListener('window:scroll', [])
  onScroll(): void {
    if (!this.hasMorePosts || this.loading || this.isLoadingMore) return;
    
    // Auto-scroll is only for feed, trending, and likes
    if (this.router.url.includes('/saved') || this.router.url.includes('/comments')) return;

    const scrollTop = window.scrollY || document.documentElement.scrollTop;
    const clientHeight = window.innerHeight || document.documentElement.clientHeight;
    const scrollHeight = document.documentElement.scrollHeight;

    // Trigger load when scrolled within 300px of bottom
    if (scrollTop + clientHeight >= scrollHeight - 300) {
      this.loadFeed(true);
    }
  }

  loadFeed(isLoadMore = false) {
    if (isLoadMore) {
      if (!this.hasMorePosts || this.isLoadingMore) return;
      this.isLoadingMore = true;
      this.currentPage++;
    } else {
      this.loading = true;
      this.currentPage = 0;
      this.hasMorePosts = true;
      this.posts = [];
    }

    let fetchObservable = this.postService.getFeed(this.currentPage, this.pageSize);

    if (this.router.url.includes('/saved')) {
      fetchObservable = this.postService.getSavedPosts();
      this.hasMorePosts = false; // No pagination for saved yet
    } else if (this.router.url.includes('/likes')) {
      fetchObservable = this.postService.getLikedPosts(this.currentPage, this.pageSize);
    } else if (this.router.url.includes('/comments')) {
      fetchObservable = this.postService.getCommentedPosts();
      this.hasMorePosts = false;
    } else if (this.router.url.includes('/explore')) {
      fetchObservable = this.postService.getTrending(this.currentPage, this.pageSize);
    }

    fetchObservable.subscribe({
      next: (posts: Post[]) => {
        const newPosts = (posts || []).map(p => ({
          ...p,
          // Use flags directly from backend (note the backend field name mapping)
          savedByUser: p.savedByUser || p.saveByuser,
          displayTime: this.calculateTimeAgo(p.createdAt)
        }));

        if (isLoadMore) {
          this.posts = [...this.posts, ...newPosts];
          if (newPosts.length < this.pageSize) {
            this.hasMorePosts = false;
          }
          this.isLoadingMore = false;
        } else {
          this.posts = newPosts;
          if (newPosts.length < this.pageSize) {
            this.hasMorePosts = false;
          }
          this.loading = false;
        }
      },
      error: (err) => {
        console.error('Feed load failed', err);
        this.loading = false;
        this.isLoadingMore = false;
      }
    });
  }

  loadProfile() {
    this.userService.getProfile().subscribe(); // Handled automatically by service subject
  }

  likePost(post: Post) {
    if (!post.postId || !this.userService.currentUser) return;

    // Optimistic UI update
    post.likedByUser = !post.likedByUser;
    post.likeCount = post.likedByUser ? (post.likeCount || 0) + 1 : Math.max(0, (post.likeCount || 1) - 1);

    this.postService.likePost(post.postId).subscribe({
      next: (res) => {
        post.likedByUser = res === 'liked';
        // Sync real like count from server
        this.postService.getLikes(post.postId!).subscribe({
          next: (count) => post.likeCount = count,
          error: () => { } // keep optimistic count on failure
        });
      },
      error: () => {
        // Revert optimistic update on failure
        post.likedByUser = !post.likedByUser;
        post.likeCount = post.likedByUser ? (post.likeCount || 0) + 1 : Math.max(0, (post.likeCount || 1) - 1);
        console.error('Like failed');
      }
    });
  }

  goToComments() {
    this.router.navigate(['/comments']);
  }

  goToProfile(username: string | undefined) {
    if (username) {
      this.router.navigate(['/profile', username]);
    }
  }

  savePost(post: Post) {
    if (!post.postId) return;
    this.postService.savePost(post.postId).subscribe({
      next: (res) => {
        if (res === 'saved') {
          post.savedByUser = true;
          this.showToast('\u2713 Saved!', '#10b981');
        } else {
          post.savedByUser = false;
          this.showToast('\u2715 Removed from saved', '#6b7280');
        }
      },
      error: () => this.showToast('Failed to save', '#ef4444')
    });
  }

  showToast(msg: string, color = '#10b981') {
    this.toast = msg;
    this.toastColor = color;
    setTimeout(() => this.toast = '', 2000);
  }

  // Create Post Methods
  createPost() {
    if (!this.newPostTitle.trim()) return;

    const newPost: Post = {
      title: this.newPostTitle,
      tags: this.selectedTags,
      user: this.currentUser?.userId || 0,
      userName: this.currentUser?.userName,
      likeCount: 0,
      createdAt: new Date().toISOString(),
      postUrl: this.newPostImageUrl
    };

    this.postService.createPost(newPost).subscribe({
      next: (res) => {
        this.posts = [res, ...this.posts];
        this.newPostTitle = '';
        this.newPostImageUrl = '';
        this.showImageInput = false;
        this.selectedTags = [];
        this.showTagInput = false;
        this.showToast('\u2713 Post created!', '#10b981');
      },
      error: () => this.showToast('Failed to create post', '#ef4444')
    });
  }

  addTag() {
    const tag = this.tagInput.trim().replace(/^#/, '');
    if (tag && !this.selectedTags.includes(tag)) {
      this.selectedTags.push(tag);
      this.tagInput = '';
      this.tagRecommendations = [];
    }
  }

  removeTag(tag: string) {
    this.selectedTags = this.selectedTags.filter(t => t !== tag);
  }

  onTagInput() {
    if (this.tagInput.length > 1) {
      this.postService.findTags(this.tagInput).subscribe((res: any[]) => {
        this.tagRecommendations = res;
      });
    } else {
      this.tagRecommendations = [];
    }
  }

  selectTag(tagName: string) {
    if (!this.selectedTags.includes(tagName)) {
      this.selectedTags.push(tagName);
    }
    this.tagInput = '';
    this.tagRecommendations = [];
  }

  addComment(post: Post) {
    if (!post.postId || !post.newCommentText?.trim() || !this.userService.currentUser) return;
    const userId = this.userService.currentUser.userId!;

    const text = post.newCommentText.trim();
    post.newCommentText = '';

    this.postService.addComment(post.postId, userId, text).subscribe({
      next: (commentsFromServer) => {
        post.comments = commentsFromServer;
      },
      error: () => {
        alert('Failed to add comment');
        post.newCommentText = text;
      }
    });
  }

  public calculateTimeAgo(date: string | undefined): string {
    if (!date) return '';
    if (!date.endsWith('Z')) date += 'Z';
    const diff = Date.now() - new Date(date).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return 'now';
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `${hrs}h`;
    const days = Math.floor(hrs / 24);
    return `${days}d`;
  }
}
