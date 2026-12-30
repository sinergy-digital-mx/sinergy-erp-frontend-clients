import { HttpClient } from '@angular/common/http';
import { Injectable, computed, inject, signal } from '@angular/core';
import { Subject, firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { AuthService } from '../../services/auth.service';
import { chatMarkdownToHtml } from '../../utils/chat-markdown.util';
import { resolveHttpErrorMessage } from '../../utils/http-error-message.util';
import { downscaleImage } from '../../utils/image-downscale.util';
import {
  AgentCardState,
  AgentChatConfig,
  AgentConfirmResponse,
  AgentMessage,
  AgentTurnResponse,
  toAgentHistory,
} from './agent-chat.model';

const MAX_IMAGE_SIDE = 1800;

/** Una conversación con un agente. Vive en memoria: sigue ahí al cambiar de pantalla y se borra al recargar. */
export class AgentConversation {
  readonly messages = signal<AgentMessage[]>([]);
  readonly sending = signal(false);
  readonly draft = signal('');
  readonly empty = computed(() => !this.messages().length);
  private nextId = 1;
  private turn = 0;

  constructor(private readonly http: HttpClient) {}

  clear(): void {
    // Lo que venga en camino ya no se muestra.
    this.turn += 1;
    this.sending.set(false);
    this.messages.set([]);
  }

  async send(config: AgentChatConfig, text: string, files: File[]): Promise<void> {
    if (this.sending() || (!text && !files.length)) return;
    const turn = ++this.turn;
    const { history, message } = toAgentHistory(this.messages(), text);
    this.add({ role: 'user', text, files: files.map((file) => file.name) });
    this.sending.set(true);
    try {
      const body = new FormData();
      body.append('message', message);
      body.append('history', JSON.stringify(history));
      for (const [key, value] of Object.entries(config.scope ?? {})) body.append(key, value);
      for (const file of files) {
        const image = file.type.startsWith('image/');
        body.append('files', image ? await downscaleImage(file, MAX_IMAGE_SIDE) : file, file.name);
      }
      const response = await firstValueFrom(
        this.http.post<AgentTurnResponse>(`${environment.api}/${config.path}/turn`, body),
      );
      if (turn !== this.turn) return;
      config.session?.onResponse(response);
      const actions = response.actions ?? [];
      this.add({
        role: 'assistant',
        text: response.reply,
        html: chatMarkdownToHtml(response.reply),
        cards: actions.flatMap((card): AgentCardState[] =>
          card.type === 'confirm' ? [{ card, status: 'open', error: null, result: null }] : [],
        ),
        links: actions.flatMap((action) => (action.type === 'navigate' ? [action] : [])),
      });
    } catch (error) {
      if (turn !== this.turn) return;
      if (config.session?.onError(error)) {
        this.draft.set(text);
        this.sending.set(false);
        return;
      }
      this.add({ role: 'assistant', text: resolveHttpErrorMessage(error, 'No pude responder. Intenta otra vez.'), failed: true });
    }
    this.sending.set(false);
  }

  /** true = se intentó guardar: la pantalla se actualiza aunque falle, porque pudo guardarse una parte. */
  async confirm(config: AgentChatConfig, messageId: number, index: number): Promise<boolean> {
    const state = this.messages().find((message) => message.id === messageId)?.cards[index];
    if (!state || state.status !== 'open') return false;
    this.patch(messageId, index, { status: 'saving', error: null });
    try {
      const result = await firstValueFrom(
        this.http.post<AgentConfirmResponse>(`${environment.api}/${config.path}/confirm`, {
          ...config.scope,
          kind: state.card.kind,
          payload: state.card.payload,
        }),
      );
      config.session?.onResponse(result);
      this.patch(messageId, index, { status: 'done', result });
      return true;
    } catch (error) {
      if (config.session?.onError(error)) return false;
      this.patch(messageId, index, { status: 'open', error: resolveHttpErrorMessage(error, 'No se pudo guardar') });
      return true;
    }
  }

  dismiss(messageId: number, index: number): void {
    this.patch(messageId, index, { status: 'dismissed', error: null });
  }

  private add(message: Partial<AgentMessage> & Pick<AgentMessage, 'role' | 'text'>): void {
    this.messages.update((list) => [...list, { files: [], cards: [], links: [], ...message, id: this.nextId++ }]);
  }

  private patch(messageId: number, index: number, changes: Partial<AgentCardState>): void {
    this.messages.update((list) =>
      list.map((message) =>
        message.id !== messageId
          ? message
          : { ...message, cards: message.cards.map((state, i) => (i === index ? { ...state, ...changes } : state)) },
      ),
    );
  }
}

/** Guarda las conversaciones abiertas por usuario y agente. */
@Injectable({ providedIn: 'root' })
export class AgentChatService {
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly conversations = new Map<string, AgentConversation>();
  /** El panel sigue abierto al pasar de una pantalla a otra del mismo agente. */
  readonly openPath = signal<string | null>(null);
  /** Ruta del agente que acaba de guardar. La escucha la pantalla abierta, aunque sea otra que la que confirmó. */
  readonly saved = new Subject<string>();

  conversation(key: string): AgentConversation {
    const user = this.auth.user_info;
    const id = `${user?.tenant_id}:${user?.sub}:${key}`;
    let found = this.conversations.get(id);
    if (!found) {
      found = new AgentConversation(this.http);
      this.conversations.set(id, found);
    }
    return found;
  }
}
