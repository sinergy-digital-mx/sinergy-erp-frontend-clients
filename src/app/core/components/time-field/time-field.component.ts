import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  forwardRef,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { formatTime12, parseTimeInput, timeOptions } from '../../utils/time-input.util';

/**
 * Hora con teclado: al llegar con Enter o Tab se abre la lista; se escribe «10», «10am» o «1430», o
 * se elige con flechas, y Enter la acepta y sigue. En pantallas táctiles usa el selector del equipo.
 * El valor es 'HH:mm' o ''.
 */
@Component({
  selector: 'app-time-field',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './time-field.component.html',
  styleUrl: './time-field.component.scss',
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => TimeFieldComponent), multi: true }],
})
export class TimeFieldComponent implements ControlValueAccessor {
  readonly inputId = input<string>('');
  /** Posición en la captura con Enter (atributo data-nav del campo). */
  readonly nav = input<string | null>(null);
  readonly label = input('Hora de entrega');

  private readonly box = viewChild<ElementRef<HTMLInputElement>>('box');
  private readonly list = viewChild<ElementRef<HTMLElement>>('list');

  readonly native = typeof window !== 'undefined' && !!window.matchMedia?.('(pointer: coarse)').matches;
  readonly value = signal('');
  readonly text = signal('');
  readonly open = signal(false);
  readonly disabled = signal(false);
  readonly active = signal(-1);
  /** Solo filtra lo que se está escribiendo; al abrir salen todas. */
  private readonly typed = signal('');
  readonly options = computed(() => timeOptions(this.typed()));
  readonly format = formatTime12;

  private onChange: (value: string) => void = () => undefined;
  private onTouched: () => void = () => undefined;

  writeValue(value: string | null): void {
    const time = /^\d{2}:\d{2}/.test(String(value ?? '')) ? String(value).slice(0, 5) : '';
    this.value.set(time);
    this.text.set(formatTime12(time));
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }

  show(): void {
    if (this.disabled() || this.open()) return;
    this.typed.set('');
    this.open.set(true);
    const options = this.options();
    const current = options.indexOf(this.value());
    this.active.set(current);
    this.box()?.nativeElement.select();
    // Sin hora elegida la lista abre a media mañana, no en la madrugada.
    this.scrollTo(current >= 0 ? current : options.indexOf('08:00'));
  }

  onInput(text: string): void {
    this.text.set(text);
    this.typed.set(text);
    this.open.set(true);
    this.active.set(text.trim() ? 0 : -1);
    this.scrollTo(0);
  }

  onNative(value: string): void {
    this.commit(value);
  }

  onKeydown(event: KeyboardEvent): void {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!this.open()) {
        this.show();
        return;
      }
      const count = this.options().length;
      if (!count) return;
      const from = this.active() < 0 ? this.options().indexOf('08:00') - (event.key === 'ArrowDown' ? 1 : 0) : this.active();
      this.active.set((from + (event.key === 'ArrowDown' ? 1 : -1) + count) % count);
      this.scrollTo(this.active());
    } else if (event.key === 'Enter') {
      if (event.ctrlKey || event.metaKey) {
        this.accept();
        return;
      }
      // La lista se cierra antes de que el formulario reciba el Enter: así avanza al siguiente campo.
      this.accept();
      this.box()?.nativeElement.setAttribute('aria-expanded', 'false');
      event.preventDefault();
    } else if (event.key === 'Escape' && this.open()) {
      event.preventDefault();
      event.stopPropagation();
      this.text.set(formatTime12(this.value()));
      this.open.set(false);
    }
  }

  onBlur(): void {
    this.accept();
    this.onTouched();
  }

  pick(event: Event, option: string): void {
    event.preventDefault();
    this.commit(option);
  }

  private accept(): void {
    if (!this.open()) return;
    const option = this.active() >= 0 ? this.options()[this.active()] : null;
    if (option) this.commit(option);
    else if (!this.text().trim()) this.commit('');
    else {
      this.commit(parseTimeInput(this.text()) ?? this.value());
    }
  }

  private commit(value: string): void {
    const time = value ? value.slice(0, 5) : '';
    this.open.set(false);
    this.text.set(formatTime12(time));
    if (time === this.value()) return;
    this.value.set(time);
    this.onChange(time);
  }

  private scrollTo(index: number): void {
    setTimeout(() => {
      const list = this.list()?.nativeElement;
      const row = list?.children[index] as HTMLElement | undefined;
      if (list && row) list.scrollTop = row.offsetTop - list.clientHeight / 2 + row.clientHeight / 2;
    });
  }
}
