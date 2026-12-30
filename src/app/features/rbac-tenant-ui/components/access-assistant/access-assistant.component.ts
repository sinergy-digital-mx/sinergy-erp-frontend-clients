import { ChangeDetectionStrategy, Component, computed, inject, output, signal } from '@angular/core';
import { AgentChatComponent } from '../../../../core/components/agent-chat/agent-chat.component';
import type { AgentChatConfig } from '../../../../core/components/agent-chat/agent-chat.model';
import { SUBMODULES } from '../../../../core/config/submodules';
import { AuthService } from '../../../../core/services/auth.service';
import { ACCESS_ASSISTANT_KEY, ACCESS_ASSISTANT_PATH, AccessSessionService } from '../../services/access-session.service';

/**
 * Botón y panel del asistente de accesos. Solo sale para administradores (Dirección) de una organización que lo tenga
 * prendido; el servidor lo vuelve a revisar en cada llamada.
 */
@Component({
  selector: 'app-access-assistant',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AgentChatComponent],
  templateUrl: './access-assistant.component.html',
  styleUrl: './access-assistant.component.scss',
})
export class AccessAssistantComponent {
  private readonly auth = inject(AuthService);
  readonly session = inject(AccessSessionService);

  /** Se aplicó un cambio de roles. */
  readonly changed = output<void>();

  readonly available = this.auth.hasAnyAdminRole() && this.auth.hasFeature(SUBMODULES.accessAssistant);
  readonly password = signal('');
  readonly visible = signal(false);
  readonly endingSoon = computed(() => this.session.secondsLeft() <= 60);
  readonly clock = computed(() => {
    const left = this.session.secondsLeft();
    return `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  });

  readonly config = computed<AgentChatConfig>(() => ({
    key: ACCESS_ASSISTANT_KEY,
    path: ACCESS_ASSISTANT_PATH,
    title: 'Asistente de accesos',
    launcher: 'Asistente',
    wide: true,
    intro: 'Pregunta quién puede hacer qué o pide un cambio. Te lo muestro completo y se guarda solo cuando lo confirmes.',
    placeholder: 'Pregunta o pide un cambio…',
    scope: { session_token: this.session.token() ?? '' },
    session: {
      locked: this.session.locked,
      onResponse: (response) => this.session.onResponse(response),
      onError: (error) => this.session.onError(error),
    },
    groups: [
      {
        title: 'Consultar',
        icon: 'fi-rr-search',
        items: [
          { label: '¿Qué puede hacer…?', prompt: '¿Qué permisos tiene ' },
          { label: '¿Quién puede ver los márgenes de inventario?' },
          { label: '¿Qué personas no tienen rol?' },
        ],
      },
      {
        title: 'Cambiar',
        icon: 'fi-rr-edit',
        items: [
          { label: 'Darle un permiso a una persona…', prompt: 'Quiero que pueda ver los márgenes de inventario: ' },
          { label: 'Cambiar el rol de alguien…', prompt: 'Cámbiale el rol a ' },
          { label: 'Crear un rol…', prompt: 'Crea un rol para ' },
          { label: 'Limitar un rol…', prompt: 'Quiero limitar el rol ' },
        ],
      },
      {
        title: 'Ordenar',
        icon: 'fi-rr-sparkles',
        items: [{ label: 'Revisa mis roles y dime qué mejorar' }],
      },
    ],
  }));

  async unlock(event: Event): Promise<void> {
    event.preventDefault();
    if (await this.session.open(this.password())) this.visible.set(false);
    this.password.set('');
  }

  lock(): void {
    this.session.close('Cerraste la sesión.');
  }
}
