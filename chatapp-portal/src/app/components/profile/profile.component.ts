import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { UserService, User } from '../../services/user.service';
import { PostService, Post } from '../../services/post.service';
import {
  LucideAngularModule,
  Heart, MessageCircle, Send, Bookmark, MoreVertical, X
} from 'lucide-angular';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule, FormsModule],
  templateUrl: './profile.component.html',
  styleUrl: './profile.component.css'
})
export class ProfileComponent implements OnInit {
  profileUser: User | null = null;
  posts: Post[] = [];
  commentedPosts: Post[] = [];
  activeTab: 'posts' | 'comments' = 'posts';
  loading = true;
  isFollowing = false;
  isOwnProfile = false;

  HeartIcon = Heart;
  MessageCircleIcon = MessageCircle;
  SendIcon = Send;
  BookmarkIcon = Bookmark;
  MoreVerticalIcon = MoreVertical;
  XIcon = X;

  // Followers / Following
  followers: User[] = [];
  followings: User[] = [];
  showFollowers = false;
  showFollowings = false;
  listLoading = false;

  // Edit Profile
  showEditModal = false;
  showAvatarPreviewModal = false;
  editBio = '';
  previewUrl = '';
  previewBannerUrl = '';
  selectedFile: File | null = null;
  selectedBannerFile: File | null = null;
  isUploading = false;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    public userService: UserService,
    private postService: PostService,
    private http: HttpClient
  ) { }

  openEditModal() {
    this.editBio = this.profileUser?.userbio || '';
    this.previewUrl = this.profileUser?.userProfile || '';
    this.previewBannerUrl = this.profileUser?.banner || '';
    this.selectedFile = null;
    this.selectedBannerFile = null;
    this.showEditModal = true;
  }

  editProfilePicture(event: Event) {
    event.stopPropagation();
    const fileInput = document.getElementById('avatarFileInput') as HTMLInputElement;
    if (fileInput) {
      fileInput.click();
    }
  }

  onAvatarFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      this.isUploading = true;
      this.uploadFile(file).then(newUrl => {
        if (this.profileUser) {
          this.profileUser.userProfile = newUrl;
          this.userService.updateProfile(this.profileUser).subscribe({
            next: () => {
              if (this.userService.currentUser) {
                this.userService.currentUser.userProfile = newUrl;
                localStorage.setItem('user', JSON.stringify(this.userService.currentUser));
              }
              this.isUploading = false;
            },
            error: (err) => {
              console.error('Failed to update profile picture', err);
              alert('Failed to update profile picture');
              this.isUploading = false;
            }
          });
        }
      }).catch(err => {
        console.error('Cloudinary upload failed:', err);
        alert('Image upload failed.');
        this.isUploading = false;
      });
      event.target.value = '';
    }
  }

  goToChat() {
    if (this.profileUser?.userId) {
      this.router.navigate(['/messages'], {
        queryParams: {
          userId: this.profileUser.userId,
          userName: this.profileUser.userName
        }
      });
    }
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      this.rawFileToCrop = file;
      this.cropperMode = 'avatar';
      this.cropperZoom = 1;
      this.cropperPanX = 0;
      this.cropperPanY = 0;

      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.cropperImageSrc = e.target.result;
        this.showCropperModal = true;
      };
      reader.readAsDataURL(file);
      event.target.value = '';
    }
  }

  onBannerSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      this.rawFileToCrop = file;
      this.cropperMode = 'banner';
      this.cropperZoom = 1;
      this.cropperPanX = 0;
      this.cropperPanY = 0;

      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.cropperImageSrc = e.target.result;
        this.showCropperModal = true;
      };
      reader.readAsDataURL(file);
      event.target.value = '';
    }
  }

  rawFileToCrop: File | null = null;
  cropperMode: 'avatar' | 'banner' = 'avatar';
  cropperImageSrc = '';
  cropperZoom = 1;
  cropperPanX = 0;
  cropperPanY = 0;
  isDraggingCropper = false;
  startX = 0;
  startY = 0;
  showCropperModal = false;

  startCropperDrag(event: MouseEvent | TouchEvent) {
    event.preventDefault();
    this.isDraggingCropper = true;
    const clientX = event instanceof MouseEvent ? event.clientX : event.touches[0].clientX;
    const clientY = event instanceof MouseEvent ? event.clientY : event.touches[0].clientY;
    this.startX = clientX - this.cropperPanX;
    this.startY = clientY - this.cropperPanY;
  }

  onCropperDrag(event: MouseEvent | TouchEvent) {
    if (!this.isDraggingCropper) return;
    const clientX = event instanceof MouseEvent ? event.clientX : event.touches[0].clientX;
    const clientY = event instanceof MouseEvent ? event.clientY : event.touches[0].clientY;
    this.cropperPanX = clientX - this.startX;
    this.cropperPanY = clientY - this.startY;
  }

  endCropperDrag() {
    this.isDraggingCropper = false;
  }

  applyCrop() {
    const guide = document.getElementById('cropperGuide');
    const image = document.getElementById('cropperImage');

    if (!guide || !image || !this.rawFileToCrop) {
      this.showCropperModal = false;
      return;
    }

    const guideRect = guide.getBoundingClientRect();
    const imageRect = image.getBoundingClientRect();

    const img = new Image();
    img.src = this.cropperImageSrc;
    img.onload = () => {
      const canvas = document.createElement('canvas');

      if (this.cropperMode === 'avatar') {
        canvas.width = 400;
        canvas.height = 400;
      } else {
        canvas.width = 1000;
        canvas.height = 400;
      }

      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const scaleX = img.naturalWidth / imageRect.width;
      const scaleY = img.naturalHeight / imageRect.height;

      const sx = (guideRect.left - imageRect.left) * scaleX;
      const sy = (guideRect.top - imageRect.top) * scaleY;
      const sw = guideRect.width * scaleX;
      const sh = guideRect.height * scaleY;

      ctx.drawImage(
        img,
        sx, sy, sw, sh,
        0, 0, canvas.width, canvas.height
      );

      canvas.toBlob((blob) => {
        if (blob) {
          const croppedFile = new File([blob], this.rawFileToCrop!.name, {
            type: this.rawFileToCrop!.type || 'image/jpeg',
            lastModified: Date.now()
          });

          if (this.cropperMode === 'avatar') {
            this.selectedFile = croppedFile;
            this.previewUrl = URL.createObjectURL(croppedFile);
          } else {
            this.selectedBannerFile = croppedFile;
            this.previewBannerUrl = URL.createObjectURL(croppedFile);
          }
        }
        this.showCropperModal = false;
      }, this.rawFileToCrop!.type || 'image/jpeg', 0.95);
    };
  }

  uploadFile(file: File): Promise<string> {
    const cloudName = 'dzovbx4ze';
    const uploadPreset = 'profile_presets';
    const formData = new FormData();
    formData.append('file', file);
    formData.append('upload_preset', uploadPreset);

    return new Promise((resolve, reject) => {
      this.http.post<any>(`https://api.cloudinary.com/v1_1/${cloudName}/image/upload`, formData).subscribe({
        next: (response) => resolve(response.secure_url),
        error: (err) => reject(err)
      });
    });
  }

  async saveProfile() {
    if (!this.profileUser) return;
    this.isUploading = true;

    try {
      let avatarUrl = this.profileUser.userProfile || '';
      let bannerUrl = this.profileUser.banner || '';

      if (this.selectedFile) {
        avatarUrl = await this.uploadFile(this.selectedFile);
      }
      if (this.selectedBannerFile) {
        bannerUrl = await this.uploadFile(this.selectedBannerFile);
      }

      this.submitProfileUpdate(avatarUrl, bannerUrl);
    } catch (err) {
      this.isUploading = false;
      console.error('Image upload failed:', err);
      alert('Image upload failed. Please verify your Cloudinary configurations.');
    }
  }

  submitProfileUpdate(imageUrl: string, bannerUrl: string) {
    const updatedUser = { 
      ...this.profileUser!, 
      userbio: this.editBio,
      userProfile: imageUrl,
      banner: bannerUrl
    };
    this.userService.updateProfile(updatedUser).subscribe({
      next: (user) => {
        this.profileUser = user;
        this.isUploading = false;
        this.showEditModal = false;
      },
      error: () => {
        this.isUploading = false;
        alert('Failed to update profile');
      }
    });
  }

  deletePost(post: Post) {
    if (!post.postId || !this.userService.currentUser?.userId) return;

    // Inline confirmation check
    if (!(post as any).confirmDelete) {
      (post as any).confirmDelete = true;
      setTimeout(() => (post as any).confirmDelete = false, 3000); // reset after 3s
      return;
    }

    this.postService.deletePost(post.postId, this.userService.currentUser.userId).subscribe({
      next: () => {
        this.posts = this.posts.filter(p => p.postId !== post.postId);
        this.commentedPosts = this.commentedPosts.filter(p => p.postId !== post.postId);
        if (this.profileUser && this.profileUser.postCount) {
          this.profileUser.postCount--;
        }
        post.showMenu = false;
      },
      error: () => alert('Failed to delete post')
    });
  }

  toggleFollowers() {
    this.showFollowers = !this.showFollowers;
    if (this.showFollowers) {
      this.showFollowings = false;
      this.loadFollowers();
    }
  }

  toggleFollowing() {
    this.showFollowings = !this.showFollowings;
    if (this.showFollowings) {
      this.showFollowers = false;
      this.loadFollowing();
    }
  }

  loadFollowers() {
    if (!this.profileUser?.userEmail) {
      console.warn('Cannot load followers: profileUser email is missing');
      return;
    }
    this.listLoading = true;
    this.userService.getFollowers(this.profileUser.userEmail).subscribe({
      next: (data) => {
        this.followers = data || [];
        this.listLoading = false;

      },
      error: (err) => {
        console.error('Failed to load followers', err);
        this.followers = [];
        this.listLoading = false;
      }
    });
  }

  loadFollowing() {
    if (!this.profileUser?.userEmail) {
      console.warn('Cannot load following: profileUser email is missing');
      return;
    }
    this.listLoading = true;
    this.userService.getFollowing(this.profileUser.userEmail).subscribe({
      next: (data) => {
        this.followings = data || [];
        this.listLoading = false;

      },
      error: (err) => {
        console.error('Failed to load following', err);
        this.followings = [];
        this.listLoading = false;
      }
    });
  }

  navigateToUser(username: string) {
    this.showFollowers = false;
    this.showFollowings = false;
    this.router.navigate(['/profile', username]);
  }

  closeFollowModals() {
    this.showFollowers = false;
    this.showFollowings = false;
  }

  isUserFollowing(userId?: number): boolean {
    if (!userId || !this.userService.currentUser) return false;
    return !!this.userService.currentUser.following?.includes(userId);
  }

  toggleFollowUser(user: User, event: Event) {
    event.stopPropagation(); // Avoid navigating to their profile
    if (!user.userId || !this.userService.currentUser) return;

    const targetUserId = user.userId;
    const me = this.userService.currentUser;
    const originallyFollowing = this.isUserFollowing(targetUserId);

    // Optimistic Update
    if (originallyFollowing) {
      me.following = (me.following || []).filter(id => id !== targetUserId);
      me.followingCount = Math.max(0, (me.followingCount || 1) - 1);

      // If the profile being viewed is that user themselves, sync the UI state
      if (this.profileUser && this.profileUser.userId === targetUserId) {
        this.isFollowing = false;
        this.profileUser.followerCount = Math.max(0, (this.profileUser.followerCount || 1) - 1);
        this.profileUser.follower = (this.profileUser.follower || []).filter(id => id !== me.userId);
      }
    } else {
      me.following = [...(me.following || []), targetUserId];
      me.followingCount = (me.followingCount || 0) + 1;

      if (this.profileUser && this.profileUser.userId === targetUserId) {
        this.isFollowing = true;
        this.profileUser.followerCount = (this.profileUser.followerCount || 0) + 1;
        this.profileUser.follower = [...(this.profileUser.follower || []), me.userId!];
      }
    }

    if (this.isOwnProfile && this.profileUser) {
      this.profileUser.followingCount = me.followingCount;
      this.profileUser.following = me.following;
    }

    this.userService.updateLocalUser(me);

    this.userService.followUser(targetUserId).subscribe({
      next: () => {
        // Success
      },
      error: (err) => {
        console.error('Follow toggle inside list failed, reverting state', err);
        // Rollback on failure
        const nowFollowing = this.isUserFollowing(targetUserId);
        if (nowFollowing) {
          me.following = (me.following || []).filter(id => id !== targetUserId);
          me.followingCount = Math.max(0, (me.followingCount || 1) - 1);
        } else {
          me.following = [...(me.following || []), targetUserId];
          me.followingCount = (me.followingCount || 0) + 1;
        }

        if (this.profileUser && this.profileUser.userId === targetUserId) {
          this.isFollowing = !nowFollowing;
          if (this.isFollowing) {
            this.profileUser.followerCount = (this.profileUser.followerCount || 0) + 1;
            this.profileUser.follower = [...(this.profileUser.follower || []), me.userId!];
          } else {
            this.profileUser.followerCount = Math.max(0, (this.profileUser.followerCount || 1) - 1);
            this.profileUser.follower = (this.profileUser.follower || []).filter(id => id !== me.userId);
          }
        }

        if (this.isOwnProfile && this.profileUser) {
          this.profileUser.followingCount = me.followingCount;
          this.profileUser.following = me.following;
        }

        this.userService.updateLocalUser(me);
        alert('Action failed. Please try again.');
      }
    });
  }

  ngOnInit() {
    this.route.params.subscribe(params => {
      const username = params['username'];
      if (username) this.loadProfile(username);
    });
  }

  loadProfile(username: string) {
    this.loading = true;
    this.posts = [];
    this.followers = [];
    this.followings = [];
    this.profileUser = null;
    this.showFollowers = false;
    this.showFollowings = false;

    this.userService.getProfileByUsername(username).subscribe({
      next: (user) => {
        this.profileUser = user;
        const me = this.userService.currentUser;
        this.isOwnProfile = me?.userName === user.userName;
        this.isFollowing = !!(me?.following?.includes(user.userId!));

        if (user.userId && me?.userEmail) {
          // Load user's own posts with the viewer's email to get liked/saved status
          this.postService.getPostsByUser(user.userId, me.userEmail).subscribe({
            next: (p) => { 
              this.posts = (p || []).map(post => ({
                ...post,
                savedByUser: post.savedByUser || post.saveByuser,
                displayTime: this.calculateTimeAgo(post.createdAt)
              })); 
              this.loading = false; 
            },
            error: () => { this.posts = []; this.loading = false; }
          });

          // Load user's commented posts
          this.userService.getCommentedPostsByUser(user.userEmail).subscribe({
            next: (cp) => { this.commentedPosts = cp || []; },
            error: () => { this.commentedPosts = []; }
          });
        } else {
          this.loading = false;
        }
      },
      error: () => { this.loading = false; }
    });
  }

  toggleFollow() {
    if (!this.profileUser?.userId || !this.userService.currentUser) return;

    const targetUserId = this.profileUser.userId;
    const me = this.userService.currentUser;

    // 1. Store original state for rollback
    const wasFollowing = this.isFollowing;
    const originalFollowers = [...(this.profileUser.follower || [])];
    const originalFollowerCount = this.profileUser.followerCount || 0;

    // 2. Optimistic Update (Immediate UI Change)
    this.isFollowing = !this.isFollowing;

    if (this.isFollowing) {
      this.profileUser.followerCount = originalFollowerCount + 1;
      this.profileUser.follower = [...originalFollowers, me.userId!];
      me.following = [...(me.following || []), targetUserId];
      me.followingCount = (me.followingCount || 0) + 1;
    } else {
      this.profileUser.followerCount = Math.max(0, originalFollowerCount - 1);
      this.profileUser.follower = originalFollowers.filter(id => id !== me.userId);
      me.following = (me.following || []).filter(id => id !== targetUserId);
      me.followingCount = Math.max(0, (me.followingCount || 1) - 1);
    }

    // 3. Broadcast changes to sidebar
    this.userService.updateLocalUser(me);

    // 4. Backend Call
    this.userService.followUser(targetUserId).subscribe({
      next: (res) => {
        // Follow status updated

      },
      error: (err) => {
        // 4. Rollback on failure
        console.error('Follow failed, reverting state', err);
        this.isFollowing = wasFollowing;
        this.profileUser!.follower = originalFollowers;
        this.profileUser!.followerCount = originalFollowerCount;

        if (wasFollowing) {
          me.following = [...(me.following || []), targetUserId];
        } else {
          me.following = (me.following || []).filter(id => id !== targetUserId);
        }
        alert('Action failed. Please try again.');
      }
    });
  }

  goToProfile(username: string | undefined) {
    if (username) this.router.navigate(['/profile', username]);
  }

  likePost(post: Post) {
    if (!post.postId || !this.userService.currentUser) return;
    post.likedByUser = !post.likedByUser;
    post.likeCount = post.likedByUser ? (post.likeCount || 0) + 1 : Math.max(0, (post.likeCount || 1) - 1);

    this.postService.likePost(post.postId).subscribe({
      next: (res) => {
        post.likedByUser = res === 'liked';
        this.postService.getLikes(post.postId!).subscribe(count => post.likeCount = count);
      },
      error: () => {
        post.likedByUser = !post.likedByUser;
        post.likeCount = post.likedByUser ? (post.likeCount || 0) + 1 : Math.max(0, (post.likeCount || 1) - 1);
      }
    });
  }

  savePost(post: Post) {
    if (!post.postId) return;
    this.postService.savePost(post.postId).subscribe({
      next: (res) => { post.savedByUser = res === 'saved'; },
      error: () => { }
    });
  }

  addComment(post: Post) {
    if (!post.postId || !post.newCommentText?.trim() || !this.userService.currentUser) return;
    const userId = this.userService.currentUser.userId!;
    const text = post.newCommentText.trim();
    post.newCommentText = '';

    this.postService.addComment(post.postId, userId, text).subscribe({
      next: (comments) => { post.comments = comments; },
      error: () => { post.newCommentText = text; alert('Failed to add comment'); }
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
    return `${Math.floor(hrs / 24)}d`;
  }
}
