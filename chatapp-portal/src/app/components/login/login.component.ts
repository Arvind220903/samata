import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { UserService } from '../../services/user.service';

declare var google: any;

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './login.component.html',
  styleUrl: './login.component.css'
})
export class LoginComponent implements OnInit {
  email = '';
  password = '';
  error = '';
  loading = false;

  constructor(private userService: UserService, private router: Router) {
    if (this.userService.token) {
      this.router.navigate(['/feed']);
    }
  }

  ngOnInit() {
    // Wait for the window to load or render the button immediately if google script is already loaded
    setTimeout(() => {
      this.initializeGoogleButton();
    }, 100);
  }

  private initializeGoogleButton() {
    if (typeof google !== 'undefined') {
      google.accounts.id.initialize({
        client_id: '87968880436-pasb9gq8lqshf60ane7jmo75h1qgjq2l.apps.googleusercontent.com',
        callback: (response: any) => this.handleGoogleLogin(response)
      });

      google.accounts.id.renderButton(
        document.getElementById('google-btn'),
        { theme: 'outline', size: 'large', width: '100%', text: 'signin_with' }
      );
    }
  }

  handleGoogleLogin(response: any) {
    this.loading = true;
    this.error = '';

    this.userService.loginWithGoogle(response.credential).subscribe({
      next: () => {
        // Retrieve and save the user's profile
        this.userService.getProfile().subscribe({
          next: () => {
            this.router.navigate(['/feed']);
          },
          error: () => {
            this.error = 'Failed to load user profile. Please try again.';
            this.loading = false;
          }
        });
      },
      error: (err) => {
        this.error = err.error || 'Google Authentication failed. Please try again.';
        this.loading = false;
      }
    });
  }

  onSubmit() {
    if (!this.email || !this.password) return;
    this.loading = true;
    this.error = '';

    this.userService.login(this.email, this.password).subscribe({
      next: (token) => {
        // Token is saved inside service, now fetch profile
        this.userService.getProfile().subscribe({
          next: () => {
            this.router.navigate(['/feed']);
          },
          error: () => {
            this.error = 'Failed to load profile. Please try again.';
            this.loading = false;
          }
        });
      },
      error: (err) => {
        this.error = err.error || 'Invalid credentials. Please try again.';
        this.loading = false;
      }
    });
  }
}
