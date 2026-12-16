import { Component, AfterViewInit, OnDestroy, ViewChild, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import * as L from 'leaflet';
import { RouterModule } from '@angular/router';
import { LucideAngularModule, Search, MapPin, Navigation, LocateFixed, ChevronLeft, ChevronRight } from 'lucide-angular';
import { Subject } from 'rxjs';
import { debounceTime, distinctUntilChanged } from 'rxjs/operators';
import { PostService } from '../../services/post.service';

@Component({
  selector: 'app-explorer',
  standalone: true,
  imports: [CommonModule, FormsModule, LucideAngularModule, RouterModule],
  templateUrl: './explorer.component.html',
  styleUrls: ['./explorer.component.css']
})
export class ExplorerComponent implements AfterViewInit, OnDestroy {
  private map!: L.Map;
  private explorerPin!: L.Marker;
  private markerGroup = L.layerGroup();
  private markers: any[] = [];
  private tileFallbackApplied = false;

  @ViewChild('postListRef') postListRef!: ElementRef;
  
  lat: number = 19.0760;
  lng: number = 72.8777;
  searchQuery: string = '';

  // Search results
  posts: any[] = [];
  loading = false;
  locating = false;
  currentStartIndex = 0;

  recommendations: any[] = [];
  private searchSubject = new Subject<string>();

  readonly SearchIcon = Search;
  readonly MapPinIcon = MapPin;
  readonly NavigationIcon = Navigation;
  readonly LocateIcon = LocateFixed;
  readonly ChevronLeftIcon = ChevronLeft;
  readonly ChevronRightIcon = ChevronRight;

  constructor(private http: HttpClient, private postService: PostService) {
    this.searchSubject.pipe(
      debounceTime(300),
      distinctUntilChanged()
    ).subscribe(query => this.fetchRecommendations(query));
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  ngOnDestroy(): void {
    if (this.map) {
      this.map.remove();
    }
  }

  private initMap(): void {
    this.map = L.map('map-container', {
      center: [this.lat, this.lng],
      zoom: 13,
      zoomControl: false
    });

    const osmLayer = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
      className: 'osm-dark-tiles'
    }).addTo(this.map);

    osmLayer.on('tileerror', () => {
      if (this.tileFallbackApplied || !this.map) return;
      this.tileFallbackApplied = true;
      this.map.removeLayer(osmLayer);
      L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}', {
        attribution: 'Tiles &copy; Esri',
        maxZoom: 19,
        className: 'osm-dark-tiles'
      }).addTo(this.map);
    });

    // Ensure Leaflet recalculates dimensions after Angular route transition
    setTimeout(() => {
      this.map?.invalidateSize();
    }, 150);

    L.control.zoom({ position: 'topright' }).addTo(this.map);

    this.explorerPin = L.marker([this.lat, this.lng], {
      draggable: true,
      icon: L.divIcon({
        className: 'custom-explorer-pin',
        html: '<div class="pin-inner"></div>',
        iconSize: [40, 40],
        iconAnchor: [20, 40]
      })
    }).addTo(this.map);

    this.markerGroup.addTo(this.map);

    this.explorerPin.on('dragend', (e: any) => {
      const position = e.target.getLatLng();
      this.lat = position.lat;
      this.lng = position.lng;
      this.fetchPosts();
    });

    // Add click listener to map for quick movement
    this.map.on('click', (e: L.LeafletMouseEvent) => {
      this.lat = e.latlng.lat;
      this.lng = e.latlng.lng;
      this.explorerPin.setLatLng(e.latlng);
      this.fetchPosts();
    });

    // Load default region posts immediately, then refine via browser geolocation
    this.fetchPosts();
    this.locateMe();
  }

  fetchPosts(): void {
    this.loading = true;
    this.postService.getRegionPosts(this.lat, this.lng)
      .subscribe({
        next: (data) => {
          this.posts = data || [];
          this.currentStartIndex = 0;
          this.updateMarkersForIndex(0);
          this.loading = false;
        },
        error: (err) => {
          console.error('Failed to fetch posts', err);
          this.loading = false;
        }
      });
  }

  onListScroll(event: any): void {
    const element = event.target;
    const scrollTop = element.scrollTop;
    const cards = element.getElementsByClassName('post-card');
    
    if (cards.length === 0) return;

    // Find the first visible index based on scroll position
    let newIndex = 0;
    let accumulatedHeight = 0;
    const gap = 12; // matches gap in CSS

    for (let i = 0; i < cards.length; i++) {
      const cardHeight = cards[i].offsetHeight + gap;
      if (accumulatedHeight + cardHeight > scrollTop + 20) { // +20 for a small offset
        newIndex = i;
        break;
      }
      accumulatedHeight += cardHeight;
    }

    if (newIndex !== this.currentStartIndex) {
      this.currentStartIndex = newIndex;
      this.updateMarkersForIndex(newIndex);
    }
  }

  nextPage(): void {
    if (this.currentStartIndex + 5 < this.posts.length) {
      this.currentStartIndex += 5;
      this.updateMarkersForIndex(this.currentStartIndex);
      if (this.postListRef) this.postListRef.nativeElement.scrollTop = 0;
    }
  }

  prevPage(): void {
    if (this.currentStartIndex - 5 >= 0) {
      this.currentStartIndex -= 5;
    } else {
      this.currentStartIndex = 0;
    }
    this.updateMarkersForIndex(this.currentStartIndex);
    if (this.postListRef) this.postListRef.nativeElement.scrollTop = 0;
  }

  private updateMarkersForIndex(index: number): void {
    if (!this.map) return;
    
    // Strictly clear all previous markers using LayerGroup
    this.markerGroup.clearLayers();
    this.markers = [];

    // Map markers ALWAYS show the 5 posts currently visible in the sidebar window
    const postsToDisplay = this.posts.slice(index, index + 5);

    postsToDisplay.forEach(post => {
      const hasCoords = post.latitude != null && post.longitude != null && !(post.latitude === 0 && post.longitude === 0);
      if (hasCoords) {
        const m = L.circleMarker([post.latitude, post.longitude], {
          radius: 10,
          fillColor: '#6366f1',
          color: '#fff',
          weight: 3,
          opacity: 1,
          fillOpacity: 0.9,
          className: 'map-post-marker'
        });

        const safeUser = this.escapeHtml(post.userName || 'Anonymous');
        const safeTitle = this.escapeHtml(post.title || '');
        m.bindPopup(`
          <div class="map-popup-content">
            <b style="color: #818cf8;">@${safeUser}</b>
            <p style="margin: 4px 0 0; font-size: 13px;">${safeTitle}</p>
          </div>
        `, {
          closeButton: false,
          offset: L.point(0, -5)
        });
        
        m.addTo(this.markerGroup);
        this.markers.push(m);
      }
    });
  }

  private escapeHtml(str: string): string {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  private resetAndFetch(): void {
    if (this.postListRef) {
      this.postListRef.nativeElement.scrollTop = 0;
    }
    this.fetchPosts();
  }

  searchCity(): void {
    const q = this.searchQuery.trim();
    if (!q) return;
    this.recommendations = [];
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=1`;
    this.http.get<any[]>(url).subscribe({
      next: (data) => {
        if (data && data.length > 0) {
          this.lat = parseFloat(data[0].lat);
          this.lng = parseFloat(data[0].lon);
          this.map.setView([this.lat, this.lng], 13);
          this.explorerPin.setLatLng([this.lat, this.lng]);
          this.resetAndFetch();
        } else {
          alert("Location not found. Please be more specific.");
        }
      },
      error: (err) => {
        console.error("Search failed", err);
        alert("Location search is currently unavailable. Try dragging the pin on the map.");
      }
    });
  }

  locateMe(): void {
    if (navigator.geolocation) {
      this.locating = true;
      navigator.geolocation.getCurrentPosition((pos) => {
        this.lat = pos.coords.latitude;
        this.lng = pos.coords.longitude;
        this.map?.setView([this.lat, this.lng], 13);
        this.explorerPin?.setLatLng([this.lat, this.lng]);
        this.locating = false;
        this.resetAndFetch();
      }, () => {
        this.locating = false;
        this.fetchPosts();
      }, { enableHighAccuracy: true, timeout: 5000, maximumAge: 60000 });
    } else {
      this.fetchPosts();
    }
  }

  onSearchInput(): void {
    this.searchSubject.next(this.searchQuery);
  }

  private fetchRecommendations(query: string): void {
    const q = (query || '').trim();
    if (q.length < 3) {
      this.recommendations = [];
      return;
    }
    const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5`;
    this.http.get<any[]>(url).subscribe({
      next: (data) => {
        this.recommendations = data || [];
      },
      error: (err) => {
        console.error('Autocomplete failed', err);
        this.recommendations = [];
      }
    });
  }

  selectRecommendation(rec: any): void {
    this.lat = parseFloat(rec.lat);
    this.lng = parseFloat(rec.lon);
    this.searchQuery = rec.display_name;
    this.recommendations = [];
    this.map.setView([this.lat, this.lng], 13);
    this.explorerPin.setLatLng([this.lat, this.lng]);
    this.resetAndFetch();
  }
}
