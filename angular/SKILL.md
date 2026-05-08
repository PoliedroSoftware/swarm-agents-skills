---
name: angular-frontend
description: Master skill for Angular frontend development with SwarmAgents. Covers standalone components, signals, Tailwind CSS, HTTP patterns, routing, testing, and all frontend agent conventions. Load this when working on any Angular frontend project.
stack: angular
frameworks: [angular, tailwindcss, typescript]
version: 1.0.0
---

# Angular Frontend Skill Pack

Comprehensive patterns, conventions, and agent instructions for Angular frontend projects in the SwarmAgents ecosystem.

## Architecture

```
src/app/
├── app.ts / app.html / app.css              # Root component
├── app.config.ts                            # DI providers
├── app.routes.ts                            # Lazy-loaded routes
├── models/                                  # TypeScript interfaces from OpenAPI
│   └── {resource}.model.ts
├── services/                                # Signal-based state + HTTP
│   └── {resource}.service.ts
└── pages/                                   # Lazy-loaded page components
    ├── {resource}-list/
    │   ├── {resource}-list.component.ts
    │   └── {resource}-list.component.html
    └── {resource}-form/
        ├── {resource}-form.component.ts
        └── {resource}-form.component.html
```

## Component conventions

### Mandatory

- **Standalone**: `standalone: true` on every `@Component`.
- **OnPush**: `changeDetection: ChangeDetectionStrategy.OnPush` everywhere.
- **Signals**: `signal()`, `computed()`, `effect()`. No `BehaviorSubject`.
- **Lazy loading**: `loadComponent()` in routes, never direct imports.
- **One component per file**: extract at ~150 lines.

### Component skeleton

```typescript
import { ChangeDetectionStrategy, Component, inject, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SomeService } from '../../services/some.service';

@Component({
  selector: 'app-something',
  standalone: true,
  imports: [RouterLink],
  templateUrl: './something.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SomethingComponent implements OnInit {
  protected readonly service = inject(SomeService);

  ngOnInit(): void {
    this.service.loadData();
  }
}
```

### Template patterns

```html
<!-- If/else -->
@if (service.loading()) {
  <div>Loading...</div>
} @else if (service.error(); as error) {
  <div class="text-red-600">{{ error }}</div>
} @else {
  <!-- content -->
}

<!-- For loop -->
@for (item of items(); track item.id) {
  <tr>...</tr>
} @empty {
  <tr><td>No items found.</td></tr>
}
```

## Signal-based state (service)

```typescript
import { computed, inject, Injectable, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';

@Injectable({ providedIn: 'root' })
export class ProductsService {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = '/api/products';

  // ─── state ───
  private readonly _page = signal<PagedResult<ProductDto> | null>(null);
  private readonly _loading = signal(false);
  private readonly _error = signal<string | null>(null);

  // ─── exposed read-only signals ───
  readonly page = this._page.asReadonly();
  readonly loading = this._loading.asReadonly();
  readonly error = this._error.asReadonly();
  readonly items = computed(() => this._page()?.items ?? []);

  // ─── actions ───
  async loadList(pageNumber = 1, pageSize = 20): Promise<void> {
    this._loading.set(true);
    this._error.set(null);
    try {
      const result = await firstValueFrom(
        this.http.get<PagedResult<ProductDto>>(`${this.baseUrl}`, {
          params: { pageNumber, pageSize },
        }),
      );
      this._page.set(result);
    } catch (e) {
      this._error.set(this.message(e));
    } finally {
      this._loading.set(false);
    }
  }

  clearError(): void { this._error.set(null); }
  private message(e: unknown): string { ... }
}
```

## Reactive forms

```typescript
import { FormBuilder, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';

@Component({
  // ...
  imports: [ReactiveFormsModule, RouterLink],
})
export class ProductFormComponent {
  private readonly fb = inject(FormBuilder);
  private readonly products = inject(ProductsService);

  form: FormGroup = this.fb.group({
    sku: ['', [Validators.required, Validators.maxLength(32), Validators.pattern('^[A-Z0-9-]+$')]],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    description: ['', Validators.maxLength(2000)],
    priceAmount: [0, [Validators.required, Validators.min(0)]],
    priceCurrency: ['USD', [Validators.required, Validators.minLength(3), Validators.maxLength(3)]],
    stockQuantity: [0, [Validators.required, Validators.min(0)]],
  });

  async submit(): Promise<void> {
    if (this.form.invalid) { this.form.markAllAsTouched(); return; }
    // ...
  }

  error(name: string): string | null {
    const c = this.form.get(name);
    if (!c || !c.touched || !c.errors) return null;
    if (c.errors['required']) return 'Required';
    if (c.errors['maxlength']) return `Max ${c.errors['maxlength'].requiredLength} chars`;
    return 'Invalid';
  }
}
```

## Routing (lazy loading)

```typescript
import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: 'products',
    loadComponent: () =>
      import('./pages/product-list/product-list.component').then(
        (m) => m.ProductListComponent,
      ),
  },
  {
    path: 'products/new',
    loadComponent: () =>
      import('./pages/product-form/product-form.component').then(
        (m) => m.ProductFormComponent,
      ),
  },
  {
    path: 'products/:id/edit',
    loadComponent: () =>
      import('./pages/product-form/product-form.component').then(
        (m) => m.ProductFormComponent,
      ),
  },
  { path: '', redirectTo: '/products', pathMatch: 'full' },
  { path: '**', redirectTo: '/products' },
];
```

## App config (DI)

```typescript
import { ApplicationConfig } from '@angular/core';
import { provideHttpClient, withFetch } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';

export const appConfig: ApplicationConfig = {
  providers: [
    provideHttpClient(withFetch()),
    provideRouter(routes),
  ],
};
```

## Tailwind CSS v4

```css
/* src/styles.css */
@import "tailwindcss";
```

### Component styling patterns

```html
<!-- Table -->
<div class="overflow-hidden rounded-lg border border-gray-200 bg-white shadow-sm">
  <table class="min-w-full divide-y divide-gray-200">
    <thead class="bg-gray-50">...</thead>
    <tbody class="divide-y divide-gray-100">...</tbody>
  </table>
</div>

<!-- Form -->
<form [formGroup]="form" (ngSubmit)="submit()" class="space-y-4">
  <div>
    <label class="block text-sm font-medium text-gray-700 mb-1">Name</label>
    <input formControlName="name"
           class="w-full rounded-lg border px-3 py-2 text-sm focus:border-blue-500 focus:ring-1 focus:ring-blue-500 outline-none" />
    @if (error('name'); as e) {
      <p class="mt-1 text-xs text-red-600">{{ e }}</p>
    }
  </div>
</form>

<!-- Loading spinner -->
<div class="flex justify-center py-12">
  <div class="h-8 w-8 animate-spin rounded-full border-4 border-blue-200 border-t-blue-600"></div>
</div>

<!-- Error banner -->
<div class="mb-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-red-700 text-sm">
  {{ error }}
  <button (click)="clearError()" class="ml-2 underline">Dismiss</button>
</div>

<!-- Button -->
<button type="submit"
        [disabled]="loading()"
        class="rounded-lg bg-blue-600 px-6 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50 transition-colors">
  {{ loading() ? 'Saving...' : 'Save' }}
</button>

<!-- Pagination -->
<div class="flex items-center justify-between text-sm text-gray-500">
  <span>Page {{ page() }} of {{ totalPages() }}</span>
  <div class="flex gap-2">
    <button (click)="prevPage()"
            [disabled]="!hasPrev()"
            class="rounded border px-3 py-1 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed">
      Previous
    </button>
    <button (click)="nextPage()"
            [disabled]="!hasNext()"
            class="rounded border px-3 py-1 hover:bg-gray-100 disabled:opacity-30 disabled:cursor-not-allowed">
      Next
    </button>
  </div>
</div>
```

## Generated API code

```typescript
// ⚠️ AUTO-GENERATED from contracts/api.openapi.yaml
// Do not edit by hand — extend in services/ instead.

export interface ProductDto {
  id: string;
  sku: string;
  name: string;
  description: string | null;
  priceAmount: number;
  priceCurrency: string;
  stockQuantity: number;
  createdAt: string;
  updatedAt: string;
}
```

## Proxy to backend

```javascript
// proxy.conf.mjs
const PROXY_CONFIG = {
  '/api': {
    target: 'http://localhost:5010',
    secure: false,
    changeOrigin: true,
  },
};
export default PROXY_CONFIG;
```

## Package.json scripts

```json
{
  "scripts": {
    "start": "ng serve --proxy-config proxy.conf.mjs",
    "build": "ng build",
    "test": "ng test",
    "gen:api": "npx ng-openapi-gen --input ../../contracts/api.openapi.yaml --output src/app/api"
  }
}
```

## Testing (vitest)

```typescript
// Component test
import { ComponentFixture, TestBed } from '@angular/core/testing';

describe('ProductListComponent', () => {
  let fixture: ComponentFixture<ProductListComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ProductListComponent],
    }).compileComponents();
    fixture = TestBed.createComponent(ProductListComponent);
  });

  it('should render products', () => {
    // Arrange, Act, Assert
  });
});
```

## Playwright E2E

```typescript
import { test, expect } from '@playwright/test';

test.describe('Products', () => {
  test('should create and delete a product', async ({ page }) => {
    await page.goto('/products/new');
    await page.fill('input[formControlName="sku"]', 'E2E-TEST');
    await page.fill('input[formControlName="name"]', 'Test Product');
    await page.click('button[type="submit"]');
    await expect(page.locator('text=Test Product')).toBeVisible();
  });
});
```
