import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { PostService, Post } from '../../services/post.service';
import { UserService } from '../../services/user.service';
import { LucideAngularModule, Heart, MessageCircle, Bookmark, Share2, MoreVertical, ArrowLeft } from 'lucide-angular';
import { FormsModule } from '@angular/forms';

@Component({
  selector: 'app-post-detail',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, FormsModule, RouterModule],
  templateUrl: './post-detail.component.html',
  styleUrl: './post-detail.component.css'
})
export class PostDetailComponent implements OnInit {
  post: Post | null = null;
  loading = true;
  error: string | null = null;

  // Icons
  HeartIcon = Heart;
  MessageCircleIcon = MessageCircle;
  BookmarkIcon = Bookmark;
  Share2Icon = Share2;
  MoreVerticalIcon = MoreVertical;
  ArrowLeftIcon = ArrowLeft;

  constructor(
    private route: ActivatedRoute,
    private postService: PostService,
    public userService: UserService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.route.params.subscribe(params => {
      const postId = params['id'];
      if (postId) {
        this.fetchPost(+postId);
      }
    });
  }

  fetchPost(postId: number): void {
    this.loading = true;
    this.postService.getPostById(postId).subscribe({
      next: (data) => {
        if (data) {
          this.post = data;
          this.post.savedByUser = this.post.saveByuser;
          this.post.showCommentBox = true; // Always show comments on detail page
        } else {
          this.error = "Post not found";
        }
        this.loading = false;
      },
      error: (err) => {
        console.error('Error fetching post', err);
        this.error = "Could not load post. It might have been deleted.";
        this.loading = false;
      }
    });
  }

  likePost(post: Post): void {
    if (!post.postId) return;
    this.postService.likePost(post.postId).subscribe(() => {
      post.likedByUser = !post.likedByUser;
      post.likeCount = (post.likeCount || 0) + (post.likedByUser ? 1 : -1);
    });
  }

  savePost(post: Post): void {
    if (!post.postId) return;
    this.postService.savePost(post.postId).subscribe(() => {
      post.savedByUser = !post.savedByUser;
    });
  }

  addComment(post: Post): void {
    if (!post.postId || !post.newCommentText?.trim()) return;
    const userId = this.userService.currentUser?.userId;
    if (!userId) return;

    this.postService.addComment(post.postId, userId, post.newCommentText).subscribe({
      next: (updatedComments) => {
        post.comments = updatedComments;
        post.newCommentText = '';
      }
    });
  }

  calculateTimeAgo(dateString?: string): string {
    if (!dateString) return '';
    if (!dateString.endsWith('Z')) dateString += 'Z';
    const date = new Date(dateString);
    const now = new Date();
    const diff = Math.floor((now.getTime() - date.getTime()) / 1000);

    if (diff < 60) return 'just now';
    if (diff < 3600) return Math.floor(diff / 60) + 'm';
    if (diff < 86400) return Math.floor(diff / 3600) + 'h';
    return Math.floor(diff / 86400) + 'd';
  }

  goBack(): void {
    this.router.navigate(['/feed']);
  }

  goToProfile(username: string): void {
    this.router.navigate(['/profile', username]);
  }
}
