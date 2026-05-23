import { Component } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { PostService, Post } from '../../services/post.service';
import { UserService } from '../../services/user.service';
import { LucideAngularModule, MapPin, Image as ImageIcon } from 'lucide-angular';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';

@Component({
  selector: 'app-create-post',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule, LucideAngularModule],
  templateUrl: './create-post.component.html',
  styleUrl: './create-post.component.css'
})
export class CreatePostComponent {
  MapPinIcon = MapPin;
  ImageIcon = ImageIcon;
  title: string = '';
  tagsString: string = '';
  locationName: string = '';
  imageUrl: string = '';
  selectedFile: File | null = null;
  showImageInput: boolean = false;
  isUploadingImage: boolean = false;
  recommendations: any[] = [];
  tagRecommendations: any[] = [];
  isSubmitting = false;
  isLocating = false;
  showRecommendations = false;
  showTagRecommendations = false;
  private locationSubject = new Subject<string>();
  private tagSubject = new Subject<string>();

  constructor(
    private postService: PostService,
    private userService: UserService,
    private router: Router,
    private http: HttpClient
  ) {
    this.locationSubject.pipe(
      debounceTime(400),
      distinctUntilChanged()
    ).subscribe(query => {
      this.fetchRecommendations(query);
    });

    this.tagSubject.pipe(
      debounceTime(300),
      distinctUntilChanged()
    ).subscribe(query => {
      this.fetchTagRecommendations(query);
    });
  }

  onLocationInput() {
    this.locationSubject.next(this.locationName);
  }

  onTagInput() {
    // Automatically convert spaces to clean comma separators!
    if (this.tagsString.includes(' ')) {
      const parsed = this.tagsString
        .split(/[\s,]+/) // Split by spaces or commas
        .filter(t => t.trim().length > 0)
        .join(', ');

      if (this.tagsString.endsWith(' ')) {
        this.tagsString = parsed ? parsed + ', ' : '';
      } else {
        this.tagsString = parsed;
      }
    }

    // We want to recommend based on the LAST tag being typed
    const parts = this.tagsString.split(',');
    const lastPart = parts[parts.length - 1].trim();
    if (lastPart.startsWith('#')) {
      this.tagSubject.next(lastPart.substring(1));
    } else {
      this.tagSubject.next(lastPart);
    }
  }

  fetchTagRecommendations(query: string) {
    if (!query || query.length < 1) {
      this.tagRecommendations = [];
      this.showTagRecommendations = false;
      return;
    }

    this.postService.findTags(query).subscribe({
      next: (tags) => {
        this.tagRecommendations = tags || [];
        this.showTagRecommendations = this.tagRecommendations.length > 0;
      },
      error: (err) => {
        console.error('Error fetching tags', err);
        this.tagRecommendations = [];
      }
    });
  }

  selectTag(tagName: string) {
    const parts = this.tagsString.split(',');
    parts[parts.length - 1] = ' ' + tagName; // Replace the last part with the selected tag
    this.tagsString = parts.join(',').trim();
    this.showTagRecommendations = false;
    this.tagRecommendations = [];
  }

  async fetchRecommendations(query: string) {
    if (!query || query.length < 3) {
      this.recommendations = [];
      this.showRecommendations = false;
      return;
    }

    try {
      const response = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=5`);
      this.recommendations = await response.json();
      this.showRecommendations = this.recommendations.length > 0;
    } catch (error) {
      console.error('Error fetching recommendations', error);
      this.recommendations = [];
    }
  }

  selectRecommendation(loc: any) {
    this.locationName = loc.display_name;
    this.showRecommendations = false;
    this.recommendations = [];
  }

  onFileSelected(event: any) {
    const file = event.target.files[0];
    if (file) {
      this.selectedFile = file;
      const reader = new FileReader();
      reader.onload = (e: any) => {
        this.imageUrl = e.target.result;
      };
      reader.readAsDataURL(file);
    }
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

  async onSubmit() {
    if (!this.title.trim()) {
      alert('Post content cannot be empty');
      return;
    }

    this.isSubmitting = true;

    let finalImageUrl = this.imageUrl;
    if (this.selectedFile) {
      this.isUploadingImage = true;
      try {
        finalImageUrl = await this.uploadFile(this.selectedFile);
      } catch (err) {
        console.error('Image upload failed:', err);
        alert('Image upload failed. Please try again.');
        this.isSubmitting = false;
        this.isUploadingImage = false;
        return;
      }
      this.isUploadingImage = false;
    }
    
    // Parse tags (comma separated)
    const tagsArray = this.tagsString
      .split(',')
      .map(tag => tag.trim())
      .filter(tag => tag.length > 0);

    const currentUser = this.userService.currentUser;
    const userId = currentUser?.userId || 0;

    const newPost: Post = {
      title: this.title,
      tags: tagsArray,
      user: userId, // Send dummy or real userId, backend sets it anyway from Principal
      locationName: this.locationName,
      postUrl: finalImageUrl
    };

    this.postService.createPost(newPost).subscribe({
      next: (res) => {
        this.isSubmitting = false;
        this.router.navigate(['/feed']);
      },
      error: (err) => {
        console.error('Error creating post', err);
        this.isSubmitting = false;
        alert('Failed to create post. Please try again.');
      }
    });
  }

  getLocation() {
    if (navigator.geolocation) {
      this.isLocating = true;
      navigator.geolocation.getCurrentPosition(
        async (position) => {
          const lat = position.coords.latitude;
          const lon = position.coords.longitude;
          try {
            const response = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
            const data = await response.json();
            if (data && data.address) {
              const city = data.address.city || data.address.town || data.address.village || data.address.county;
              const country = data.address.country;
              this.locationName = city ? `${city}, ${country}` : country || 'Unknown Location';
            } else {
              this.locationName = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
            }
          } catch (error) {
            console.error('Error fetching location name', error);
            this.locationName = `${lat.toFixed(4)}, ${lon.toFixed(4)}`;
          } finally {
            this.isLocating = false;
          }
        },
        (error) => {
          this.isLocating = false;
          alert('Could not get location. Please allow location access or enter manually.');
        }
      );
    } else {
      alert('Geolocation is not supported by this browser.');
    }
  }
}
