import { Component, OnInit, OnDestroy, ViewChild, ElementRef, NgZone } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ChatService, Message } from '../../services/chat.service';
import { UserService, User } from '../../services/user.service';
import { LucideAngularModule, Send, User as UserIcon, Search, MoreVertical, MessageSquare, ChevronLeft } from 'lucide-angular';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { ActivatedRoute } from '@angular/router';

@Component({
  selector: 'app-chat',
  standalone: true,
  imports: [CommonModule, LucideAngularModule, FormsModule],
  templateUrl: './chat.component.html',
  styleUrl: './chat.component.css'
})
export class ChatComponent implements OnInit, OnDestroy {
  contacts: User[] = [];
  selectedContact: User | null = null;
  messages: Message[] = [];
  newMessage: string = '';
  searchQuery: string = '';
  loading = false;

  // Icons
  SendIcon = Send;
  UserIcon = UserIcon;
  SearchIcon = Search;
  MoreVerticalIcon = MoreVertical;
  MessageSquareIcon = MessageSquare;
  ChevronLeftIcon = ChevronLeft;

  private socketSubscription?: Subscription;
  private userSubscription?: Subscription;
  @ViewChild('scrollContainer') private scrollContainer!: ElementRef;

  constructor(
    private chatService: ChatService,
    public userService: UserService,
    private route: ActivatedRoute,
    private ngZone: NgZone
  ) { }

  ngOnInit() {
    this.loadContacts();

    // Check for query parameters to start a specific chat
    this.route.queryParams.subscribe(params => {
      const userId = params['userId'];
      const userName = params['userName'];

      if (userId && userName) {
        this.selectedContact = { userId: +userId, userName: userName } as User;
        this.loadMessages(this.selectedContact);

        // Try to fetch full profile to resolve userProfile picture
        this.userService.getProfileByUsername(userName).subscribe({
          next: (profile) => {
            if (profile && this.selectedContact && this.selectedContact.userId === profile.userId) {
              this.selectedContact.userProfile = profile.userProfile;
            }
          }
        });
      }
    });

    // Establish WebSocket Connection reactively when user is resolved
    this.userSubscription = this.userService.currentUser$.subscribe(user => {
      if (user && user.userId) {
        this.chatService.connectSocket(user.userId);
      }
    });

    // Subscribe to incoming real-time messages
    this.socketSubscription = this.chatService.messages$.subscribe({
      next: (newMsg: Message) => {
        this.ngZone.run(() => {
          this.handleIncomingMessage(newMsg);
        });
      }
    });
  }

  ngOnDestroy() {
    this.socketSubscription?.unsubscribe();
    this.userSubscription?.unsubscribe();
    this.chatService.disconnectSocket();
  }

  loadContacts() {
    this.chatService.getContacts().subscribe({
      next: (data) => {
        this.contacts = (data || []).map(c => {
          if (c.lastmsg && !c.lastmsg.endsWith('Z')) c.lastmsg += 'Z';
          return c;
        });
        
        // If a contact was selected via query parameters, find its full details in contacts list
        if (this.selectedContact) {
          const matchedContact = this.contacts.find(c => c.userId === this.selectedContact?.userId);
          if (matchedContact) {
            this.selectedContact = matchedContact;
          }
        }

        // Auto-select first contact if none selected via query params
        if (!this.selectedContact && this.contacts.length > 0) {
          this.selectContact(this.contacts[0]);
        }
      }
    });
  }

  selectContact(contact: User) {
    this.selectedContact = contact;
    
    // Reset local unseen count once selected
    contact.unSeenMsgByUser = 0;
    
    this.loadMessages(contact);
  }

  loadMessages(contact: User) {
    if (!contact.userId) return;
    this.chatService.getChatHistory(contact.userId).subscribe({
      next: (data) => {
        const mappedData = (data || []).map(m => {
          if (m.createdAt && !m.createdAt.endsWith('Z')) m.createdAt += 'Z';
          return m;
        });
        const hasNewMessages = mappedData.length !== this.messages.length;
        this.messages = mappedData;
        if (hasNewMessages) {
          this.scrollToBottom();
        }
      }
    });
  }

  private scrollToBottom(): void {
    setTimeout(() => {
      if (this.scrollContainer) {
        this.scrollContainer.nativeElement.scrollTop = this.scrollContainer.nativeElement.scrollHeight;
      }
    }, 100);
  }

  sendMessage() {
    const currentUser = this.userService.currentUser;
    if (!currentUser?.userId || !this.selectedContact?.userId || !this.newMessage.trim()) return;

    const msgText = this.newMessage.trim();
    this.newMessage = '';

    const now = new Date().toISOString();
    // Optimistic update: show message immediately in local UI
    const tempMsg: Message = {
      msg: msgText,
      sender: currentUser.userId,
      receiver: this.selectedContact.userId,
      createdAt: now,
      lastmsg: now
    };
    this.messages = [...this.messages, tempMsg];
    
    // Bubble conversation to the top
    this.bubbleContactToTop(this.selectedContact.userId);
    this.selectedContact.lastmsg = now;
    
    this.scrollToBottom();

    // Send via real-time socket
    this.chatService.sendSocketMessage(currentUser.userId, this.selectedContact.userId, msgText);
  }

  handleIncomingMessage(newMsg: Message) {
    if (newMsg.createdAt && !newMsg.createdAt.endsWith('Z')) {
      newMsg.createdAt += 'Z';
    }
    const currentUserId = this.userService.currentUser?.userId;

    // 1. If we are the sender, hydrate the optimistic message with server data
    if (currentUserId && newMsg.sender === currentUserId) {
      const index = this.messages.findIndex(m => !m.msgId && m.msg === newMsg.msg && m.receiver === newMsg.receiver);
      if (index > -1) {
        // Create new array to force change detection
        const updated = [...this.messages];
        updated[index] = newMsg;
        this.messages = updated;
      }
      return;
    }

    // 2. Otherwise, we are the receiver
    const isFromSelected = this.selectedContact && newMsg.sender === this.selectedContact.userId;

    if (isFromSelected) {
      // Append to currently active chat conversation
      this.messages = [...this.messages, newMsg];
      this.scrollToBottom();

      if (this.selectedContact) {
        this.selectedContact.lastmsg = newMsg.createdAt || new Date().toISOString();
      }
    } else {
      // Message received from someone else. Find contact and update their badge/preview
      const contact = this.contacts.find(c => c.userId === newMsg.sender);
      if (contact) {
        contact.unSeenMsgByUser = (contact.unSeenMsgByUser || 0) + 1;
        contact.lastmsg = newMsg.createdAt || new Date().toISOString();
      }
    }

    // Re-sort / bubble the contact list so the active channel moves to top
    this.bubbleContactToTop(newMsg.sender);
  }

  bubbleContactToTop(userId: number) {
    const contactIndex = this.contacts.findIndex(c => c.userId === userId);
    if (contactIndex > -1) {
      const contactObj = this.contacts.splice(contactIndex, 1)[0];
      this.contacts.unshift(contactObj);
    }
  }

  getFilteredContacts() {
    if (!this.searchQuery) return this.contacts;
    return this.contacts.filter(c =>
      c.userName?.toLowerCase().includes(this.searchQuery.toLowerCase())
    );
  }
}
