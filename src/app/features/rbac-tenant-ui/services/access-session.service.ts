import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AgentChatService } from '../../../core/components/agent-chat/agent-chat.service';
import { AuthService } from '../../../core/services/auth.service';
import { resolveHttpErrorMessage } from '../../../core/utils/http-error-message.util';

export const ACCESS_ASSISTANT_PATH = 'tenant/access-assistant';
export const ACCESS_ASSISTANT_KEY = 'access-assistant';

const SESSION_ENDED = 'ACCESS_SESSION_ENDED';

/**
 * Sesión corta del asistente de accesos. La llave vive solo en memoria: al recargar se pierde y hay que volver a poner
 * la contraseña. El servidor decide cuándo termina; el reloj de aquí solo la muestra y borra la conversación a tiempo.
 */
@Injectable({ providedIn: 'root' })
export class AccessSessionService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly chats = inject(AgentChatService);

  readonly token = signal<string | null>(null);
  readonly secondsLeft = signal(0);
  /** Por qué se cerró la última; se muestra en la pantalla de contraseña. */
  readonly endedMessage = signal<string | null>(null);
  readonly opening = signal(false);
  readonly error = signal<string | null>(null);
  readonly locked = computed(() => !this.token());

  private deadline = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private owner = '';

  async open(password: string): Promise<boolean> {
    if (this.opening() || !password) return false;
    this.opening.set(true);
    this.error.set(null);
    try {
      const response = await firstValueFrom(
        this.http.post<{ session_token: string; seconds_left: number }>(`${environment.api}/${ACCESS_ASSISTANT_PATH}/session`, { password }),
      );
      this.owner = this.currentUser();
      this.endedMessage.set(null);
      this.token.set(response.session_token);
      this.extend(response.seconds_left);
      return true;
    } catch (error) {
      this.error.set(resolveHttpErrorMessage(error, 'No se pudo abrir. Intenta otra vez.'));
      return false;
    } finally {
      this.opening.set(false);
    }
  }

  /** La cierra aquí y en el servidor. */
  close(message: string | null = null): void {
    const token = this.token();
    if (!token) return;
    this.end(message);
    this.http.post(`${environment.api}/${ACCESS_ASSISTANT_PATH}/session/close`, { session_token: token }).subscribe({ error: () => undefined });
  }

  onResponse(response: unknown): void {
    const seconds = (response as { session?: { seconds_left?: number } })?.session?.seconds_left;
    if (this.token() && typeof seconds === 'number') this.extend(seconds);
  }

  /** true = el servidor ya la cerró. */
  onError(error: unknown): boolean {
    if (!(error instanceof HttpErrorResponse) || error.status !== 410 || error.error?.code !== SESSION_ENDED) return false;
    this.end(error.error?.message ?? 'La sesión se cerró. Ábrela otra vez para seguir.');
    return true;
  }

  private extend(seconds: number): void {
    this.deadline = Date.now() + seconds * 1000;
    this.secondsLeft.set(seconds);
    this.timer ??= setInterval(() => this.tick(), 1000);
  }

  private tick(): void {
    if (this.owner !== this.currentUser()) {
      this.end(null);
      return;
    }
    // Contra la hora y no restando de uno en uno: con la pestaña dormida el reloj se atrasa.
    const left = Math.max(0, Math.round((this.deadline - Date.now()) / 1000));
    this.secondsLeft.set(left);
    if (!left) this.close('La sesión se cerró por tiempo. Pon tu contraseña para seguir.');
  }

  private end(message: string | null): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
    this.token.set(null);
    this.secondsLeft.set(0);
    this.endedMessage.set(message);
    this.chats.conversation(ACCESS_ASSISTANT_KEY).clear();
  }

  private currentUser(): string {
    const user = this.auth.user_info;
    return `${user?.tenant_id}:${user?.sub}`;
  }
}
