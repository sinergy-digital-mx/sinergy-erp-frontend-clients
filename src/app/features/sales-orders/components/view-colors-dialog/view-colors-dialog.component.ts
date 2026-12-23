import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';
import { ToastService } from '../../../../core/services/toast.service';
import { VIEW_COLORS, ViewColorSettings, ViewColorsKey, ViewColorsService } from '../../services/view-colors.service';

export interface ViewColorsDialogData {
  view: ViewColorsKey;
  title: string;
  columns: { key: string; label: string }[];
  groups: { column: string; label: string; values: string[] }[];
}

/** Colores de la vista para el usuario en sesión: por valor o por columna. */
@Component({
  selector: 'app-view-colors-dialog',
  standalone: true,
  imports: [NgTemplateOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './view-colors-dialog.component.html',
  styleUrl: './view-colors-dialog.component.scss',
})
export class ViewColorsDialogComponent {
  readonly data = inject<ViewColorsDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<ViewColorsDialogComponent, boolean>);
  private readonly service = inject(ViewColorsService);
  private readonly toast = inject(ToastService);

  readonly colors = VIEW_COLORS;
  readonly tab = signal<'values' | 'columns'>('values');
  readonly draft = signal<ViewColorSettings>(structuredClone(this.service.settings(this.data.view)));
  readonly saving = signal(false);

  valueKey(column: string, value: string): string {
    return `${column}:${value}`;
  }

  pickValue(key: string): (color: string | null) => void {
    return (color) => this.setValue(key, color);
  }

  pickColumn(key: string): (color: string | null) => void {
    return (color) => this.setColumn(key, color);
  }

  private setColumn(key: string, color: string | null): void {
    this.draft.update((draft) => {
      const columns = { ...draft.columns };
      if (color) columns[key] = color;
      else delete columns[key];
      return { ...draft, columns };
    });
  }

  private setValue(key: string, color: string | null): void {
    this.draft.update((draft) => {
      const values = { ...draft.values };
      if (color) values[key] = { ...values[key], color };
      else delete values[key];
      return { ...draft, values };
    });
  }

  setRow(key: string, row: boolean): void {
    this.draft.update((draft) =>
      draft.values[key] ? { ...draft, values: { ...draft.values, [key]: { ...draft.values[key], row } } } : draft,
    );
  }

  clear(): void {
    this.draft.set({ columns: {}, values: {} });
  }

  save(): void {
    this.saving.set(true);
    this.service.save(this.data.view, this.draft()).subscribe({
      next: () => this.ref.close(true),
      error: () => {
        this.saving.set(false);
        this.toast.error('No se pudieron guardar los colores');
      },
    });
  }

  close(): void {
    this.ref.close();
  }
}
