import { Component, OnDestroy, OnInit, computed, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterLink } from '@angular/router';
import { LucideAngularModule, ArrowLeft, X, Copy } from 'lucide-angular';
import { Subscription } from 'rxjs';
import { PageHeaderComponent, StatStripComponent, StatStripItem } from '../../../../core/components/list-page';
import { ErrorLogsService } from '../../services/error-logs.service';
import { ErrorLog, ErrorLogStats } from '../../models/error-log.model';

/**
 * Errores del sistema: los errores 500 del servidor de ESTA organización (el servidor filtra por la
 * organización del token). Sirve para reportar fallas con folio, hora, usuario y pantalla.
 */
@Component({
  selector: 'app-error-logs',
  standalone: true,
  imports: [CommonModule, RouterLink, LucideAngularModule, PageHeaderComponent, StatStripComponent],
  templateUrl: './error-logs.component.html',
  styleUrl: './error-logs.component.scss',
})
export class ErrorLogsComponent implements OnInit, OnDestroy {
  readonly ArrowLeft = ArrowLeft;
  readonly X = X;
  readonly Copy = Copy;
  readonly pageSize = 25;

  // Estado que lee la plantilla (sin zone.js): signals.
  readonly loading = signal(false);
  readonly errorMessage = signal('');
  readonly rows = signal<ErrorLog[]>([]);
  readonly total = signal(0);
  readonly page = signal(1);
  readonly pages = signal(0);
  readonly search = signal('');
  readonly from = signal('');
  readonly to = signal('');
  readonly route = signal('');
  readonly stats = signal<ErrorLogStats | null>(null);
  readonly selected = signal<ErrorLog | null>(null);
  readonly copied = signal(false);

  readonly hasFilters = computed(() => !!(this.search() || this.from() || this.to() || this.route()));

  readonly statItems = computed<StatStripItem[]>(() => {
    const s = this.stats();
    const top = s?.top_routes?.[0];
    return [
      { key: 'today', label: 'Hoy', count: s?.today ?? '—', meta: 'Errores del día', tone: s?.today ? 'late' : 'good' },
      { key: 'week', label: 'Últimos 7 días', count: s?.last_7_days ?? '—', meta: s ? `${s.users_7_days} usuarios afectados` : null },
      {
        key: 'top',
        label: 'Más frecuente',
        count: top ? top.total : '—',
        meta: top ? this.screenLabel(top.route) : 'Sin errores en 7 días',
        hint: top?.route ?? null,
        clickable: !!top,
      },
      { key: null, label: 'Guardados', count: s?.total ?? '—', meta: 'Se guardan 90 días' },
    ];
  });

  private request?: Subscription;

  constructor(private errorLogs: ErrorLogsService) {}

  ngOnInit(): void {
    this.loadStats();
    this.fetch(1);
  }

  ngOnDestroy(): void {
    this.request?.unsubscribe();
  }

  onStat(key: string | null): void {
    if (key === 'today') {
      const today = this.isoDay(new Date());
      this.from.set(today);
      this.to.set(today);
      this.route.set('');
    } else if (key === 'week') {
      const start = new Date();
      start.setDate(start.getDate() - 6);
      this.from.set(this.isoDay(start));
      this.to.set('');
      this.route.set('');
    } else if (key === 'top') {
      const top = this.stats()?.top_routes?.[0];
      if (!top) return;
      this.route.set(top.route);
    } else {
      this.clearAll();
      return;
    }
    this.fetch(1);
  }

  onSearch(value: string): void {
    const next = (value ?? '').trim();
    if (next === this.search()) return;
    this.search.set(next);
    this.fetch(1);
  }

  onDate(field: 'from' | 'to', value: string): void {
    (field === 'from' ? this.from : this.to).set(value || '');
    this.fetch(1);
  }

  clearRoute(): void {
    this.route.set('');
    this.fetch(1);
  }

  clearAll(): void {
    this.search.set('');
    this.from.set('');
    this.to.set('');
    this.route.set('');
    this.fetch(1);
  }

  goPage(delta: number): void {
    const next = this.page() + delta;
    if (next < 1 || next > this.pages() || this.loading()) return;
    this.fetch(next);
  }

  open(row: ErrorLog): void {
    this.copied.set(false);
    this.selected.set(row);
  }

  close(): void {
    this.selected.set(null);
  }

  /** Copia el reporte para mandarlo a soporte (sin datos de la petición). */
  copyReport(row: ErrorLog): void {
    const text = [
      `Error ${row.status_code} · ${row.created_at}`,
      `Usuario: ${row.user_name || 'Sin usuario'}`,
      `Pantalla/acción: ${row.method} ${row.path}`,
      `Mensaje: ${row.message}`,
      `Id: ${row.id}`,
    ].join('\n');
    navigator.clipboard?.writeText(text).then(() => this.copied.set(true)).catch(() => this.copied.set(false));
  }

  /** «/api/tenant/purchase-orders/:id» → «purchase-orders». */
  screenLabel(route: string | null | undefined): string {
    const value = String(route ?? '');
    const match = /\/tenant\/([^/]+)/.exec(value);
    return (match?.[1] ?? value).replace(/[-_]/g, ' ');
  }

  date(value: string): Date | null {
    const parsed = new Date(String(value).replace(' ', 'T'));
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }

  private loadStats(): void {
    this.errorLogs.stats().subscribe({
      next: (stats) => this.stats.set(stats),
      error: () => this.stats.set(null),
    });
  }

  private fetch(page: number): void {
    this.request?.unsubscribe();
    this.loading.set(true);
    this.errorMessage.set('');
    this.request = this.errorLogs
      .list({
        page,
        limit: this.pageSize,
        search: this.search() || undefined,
        from: this.from() || undefined,
        to: this.to() || undefined,
        route: this.route() || undefined,
      })
      .subscribe({
        next: (res) => {
          this.rows.set(res.data ?? []);
          this.total.set(res.total ?? 0);
          this.page.set(res.page ?? page);
          this.pages.set(res.totalPages ?? 0);
          this.loading.set(false);
        },
        error: (err) => {
          this.rows.set([]);
          this.loading.set(false);
          this.errorMessage.set(
            err?.status === 403 ? 'No tienes permiso para ver los errores del sistema.' : 'No se pudieron cargar los errores.',
          );
        },
      });
  }

  private isoDay(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  }
}
