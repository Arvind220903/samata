import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, Subject } from 'rxjs';
import { User, UserService } from './user.service';
import { Client } from '@stomp/stompjs';
import SockJS from 'sockjs-client';
import { environment } from '../../environments/environment';

export interface Message {
  msgId?: number;
  msg: string;
  sender: number;
  receiver: number;
  createdAt?: string;
  lastmsg?: string;
}

@Injectable({
  providedIn: 'root'
})
export class ChatService {
  private apiUrl = `${environment.apiUrl}/messages`;
  private stompClient: Client | null = null;
  private messageSubject = new Subject<Message>();
  public messages$ = this.messageSubject.asObservable();

  constructor(private http: HttpClient, private userService: UserService) { }

  private get authHeaders(): HttpHeaders {
    return new HttpHeaders({
      'Authorization': `Bearer ${this.userService.token || ''}`,
      'token': this.userService.token || ''
    });
  }

  getContacts(): Observable<User[]> {
    return this.http.get<User[]>(`${this.apiUrl}/contacts`, { headers: this.authHeaders });
  }

  getChatHistory(userId: number): Observable<Message[]> {
    return this.http.get<Message[]>(`${this.apiUrl}/history/${userId}`, { headers: this.authHeaders });
  }

  sendMessage(receiverId: number, msg: string): Observable<string> {
    return this.http.post(`${this.apiUrl}/send/${receiverId}`, msg, {
      headers: this.authHeaders,
      responseType: 'text'
    });
  }

  // --- WebSocket Connection Management ---

  connectSocket(currentUserId: number): void {
    if (this.stompClient && this.stompClient.active) {
      this.disconnectSocket();
    }

    this.stompClient = new Client({
      webSocketFactory: () => new SockJS(`${environment.apiUrl}/ws-chat`),
      connectHeaders: {
        'Authorization': `Bearer ${this.userService.token || ''}`
      },
      debug: (str) => {
        // Disabled log chatter
      },
      reconnectDelay: 5000,
      heartbeatIncoming: 4000,
      heartbeatOutgoing: 4000
    });

    this.stompClient.onConnect = (frame) => {
      console.log('Successfully connected to Chat WebSocket!');
      
      // Subscribe to private user-specific message topic
      this.stompClient!.subscribe(`/topic/messages/${currentUserId}`, (message) => {
        if (message.body) {
          const parsed: Message = JSON.parse(message.body);
          this.messageSubject.next(parsed);
        }
      });
    };

    this.stompClient.onStompError = (frame) => {
      console.error('Broker reported error: ' + frame.headers['message']);
      console.error('Additional details: ' + frame.body);
    };

    this.stompClient.activate();
  }

  sendSocketMessage(senderId: number, receiverId: number, msgText: string): void {
    if (this.stompClient && this.stompClient.connected) {
      const payload: Message = {
        sender: senderId,
        receiver: receiverId,
        msg: msgText
      };
      this.stompClient.publish({
        destination: '/app/ws-chat',
        body: JSON.stringify(payload)
      });
    } else {
      console.warn('Socket connection offline. Falling back to HTTP REST...');
      this.sendMessage(receiverId, msgText).subscribe();
    }
  }

  disconnectSocket(): void {
    if (this.stompClient) {
      this.stompClient.deactivate();
      console.log('Chat Socket cleanly deactivated.');
      this.stompClient = null;
    }
  }
}
