import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import { LucideAngularModule, Bell, User, Heart, MessageSquare, Info } from 'lucide-angular';
import { UserService } from '../../services/user.service';

@Component({
  selector: 'app-notifications',
  standalone: true,
  imports: [CommonModule, RouterModule, LucideAngularModule],
  templateUrl: './notifications.component.html',
  styleUrl: './notifications.component.css'
})
export class NotificationsComponent implements OnInit {
  notifications: any[] = [];
  loading = true;

  // Icons
  BellIcon = Bell;
  UserIcon = User;
  HeartIcon = Heart;
  MessageIcon = MessageSquare;
  InfoIcon = Info;

  constructor(private userService: UserService) {}

  ngOnInit(): void {
    this.loadNotifications();
  }

  loadNotifications() {
    this.loading = true;
    this.userService.getNotifications().subscribe({
      next: (data) => {
        this.notifications = data || [];
        this.loading = false;
        
        // Clear unread count when viewing page
        this.userService.clearNotifications().subscribe();
      },
      error: () => {
        this.notifications = [];
        this.loading = false;
      }
    });
  }

  getIcon(title: string) {
    const t = title.toLowerCase();
    if (t.includes('following') || t.includes('follow')) return this.UserIcon;
    if (t.includes('liked') || t.includes('like')) return this.HeartIcon;
    if (t.includes('comment')) return this.MessageIcon;
    return this.InfoIcon;
  }

  extractUsername(title: string): string {
    if (title.includes(' Liked')) return title.split(' Liked')[0];
    if (title.includes(' started')) return title.split(' started')[0];
    if (title.includes(' commented')) return title.split(' commented')[0];
    return '';
  }
}
