import { Component, Input, Output, EventEmitter, OnChanges, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Role, RoleDefinition } from '../../models';
import { RoleService } from '../../services/role.service';
import { LucideAngularModule, Pencil, Trash2, X } from 'lucide-angular';
import { ToastService } from '../../../../core/services/toast.service';

@Component({
  selector: 'app-role-edit-form',
  standalone: true,
  imports: [ReactiveFormsModule, LucideAngularModule],
  template: `
    <h3 class="rt-name" [title]="role?.description || role?.name || ''">{{ role?.name }}</h3>
    <button type="button" class="set-act" data-tip="Editar nombre y descripción" aria-label="Editar nombre y descripción" (click)="startEdit()">
      <lucide-icon [img]="PencilIcon" [size]="14"></lucide-icon>
    </button>
    <button type="button" class="set-act set-act--bad" data-tip="Eliminar rol" aria-label="Eliminar rol" (click)="confirmDelete()">
      <lucide-icon [img]="TrashIcon" [size]="14"></lucide-icon>
    </button>

    @if (isEditing()) {
      <div class="rcd-backdrop">
        <div class="rcd-panel stm-modal" role="dialog" aria-modal="true" aria-labelledby="ref-title">
          <div class="stm-modal__head">
            <h2 id="ref-title" class="stm-modal__title">Editar rol</h2>
            <button type="button" class="stm-modal__close" aria-label="Cerrar" (click)="cancelEdit()">
              <lucide-icon [img]="XIcon" [size]="18"></lucide-icon>
            </button>
          </div>
          <form [formGroup]="roleForm" (ngSubmit)="saveRole()" class="rcd-form" novalidate>
            <div class="stm-modal__body">
              <div class="stm-grid">
                <label class="stm-field stm-field--full">
                  <span class="stm-field__label">Nombre del rol *</span>
                  <input type="text" class="stm-input" formControlName="name"
                    [class.stm-input--invalid]="roleForm.get('name')?.invalid && roleForm.get('name')?.touched">
                  @if (roleForm.get('name')?.invalid && roleForm.get('name')?.touched) {
                    <p class="stm-field__error">El nombre es requerido (2 a 50 caracteres)</p>
                  }
                </label>
                <label class="stm-field stm-field--full">
                  <span class="stm-field__label">Descripción</span>
                  <textarea class="stm-input" formControlName="description" rows="3" placeholder="Para qué es este rol (opcional)"></textarea>
                </label>
              </div>
            </div>
            <div class="stm-modal__foot">
              <button type="button" class="stm-btn stm-btn--ghost" (click)="cancelEdit()">Cancelar</button>
              <button type="submit" class="stm-btn stm-btn--primary" [disabled]="roleForm.invalid || saving()">
                @if (saving()) { <span class="stm-spinner" aria-hidden="true"></span> }
                Guardar
              </button>
            </div>
          </form>
        </div>
      </div>
    }

    @if (showDeleteConfirm()) {
      <div class="rcd-backdrop">
        <div class="rcd-panel stm-modal" role="alertdialog" aria-modal="true" aria-labelledby="red-title">
          <div class="stm-modal__head">
            <h2 id="red-title" class="stm-modal__title">Eliminar «{{ role?.name }}»</h2>
            <button type="button" class="stm-modal__close" aria-label="Cerrar" (click)="cancelDelete()">
              <lucide-icon [img]="XIcon" [size]="18"></lucide-icon>
            </button>
          </div>
          <div class="stm-modal__body">
            <p class="rt-warn">Quienes tengan este rol pierden sus permisos. No se puede deshacer.</p>
          </div>
          <div class="stm-modal__foot">
            <button type="button" class="stm-btn stm-btn--ghost" (click)="cancelDelete()">Cancelar</button>
            <button type="button" class="stm-btn stm-btn--primary rt-delete" [disabled]="deleting()" (click)="deleteRole()">
              {{ deleting() ? 'Eliminando…' : 'Eliminar' }}
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styleUrl: './role-edit-form.component.scss',
})
/** Nombre del rol con editar y eliminar, para la barra del detalle. */
export class RoleEditFormComponent implements OnChanges {
  @Input() role: Role | null = null;
  @Output() roleUpdated = new EventEmitter<Role>();
  @Output() roleDeleted = new EventEmitter<string>();

  roleForm: FormGroup;
  readonly PencilIcon = Pencil;
  readonly TrashIcon = Trash2;
  readonly XIcon = X;
  // Estado que lee la plantilla: signal (la app no usa zone.js).
  readonly isEditing = signal(false);
  readonly saving = signal(false);
  readonly showDeleteConfirm = signal(false);
  readonly deleting = signal(false);
  private roleId: string | null = null;

  constructor(
    private fb: FormBuilder,
    private roleService: RoleService,
    private toast: ToastService
  ) {
    this.roleForm = this.createForm();
  }

  ngOnChanges() {
    // Una recarga del mismo rol no borra lo que se está escribiendo.
    if (this.role?.id === this.roleId) return;
    this.roleId = this.role?.id ?? null;
    this.isEditing.set(false);
  }

  private createForm(): FormGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.minLength(2), Validators.maxLength(50)]],
      description: ['', [Validators.maxLength(200)]]
    });
  }

  private initializeForm() {
    if (this.role) {
      this.roleForm.patchValue({
        name: this.role.name || '',
        description: this.role.description || ''
      });
    }
  }

  startEdit() {
    this.isEditing.set(true);
    this.initializeForm(); // Reset form with current values
  }

  cancelEdit() {
    this.isEditing.set(false);
    this.initializeForm(); // Reset form to original values
  }

  saveRole() {
    if (!this.role || this.roleForm.invalid || this.saving()) return;

    this.saving.set(true);

    const formValue = this.roleForm.value;
    // Sin permisos: si van vacíos, el servidor borra los que tiene el rol.
    const roleDefinition: RoleDefinition = {
      name: formValue.name.trim(),
      description: formValue.description?.trim() || '',
    };

    this.roleService.updateRole(this.role.id, roleDefinition).subscribe({
      next: (updatedRole) => {
        this.toast.notify({
          message: 'Rol actualizado correctamente',
          type: 'success',
          duration: 3000,
        });
        
        this.isEditing.set(false);
        this.saving.set(false);
        this.roleUpdated.emit(updatedRole);
      },
      error: (error) => {
        console.error('Error updating role:', error);
        this.toast.notify({
          message: error.error?.message || 'Error al actualizar el rol',
          type: 'error',
          duration: 5000,
        });
        this.saving.set(false);
      }
    });
  }

  confirmDelete() {
    this.showDeleteConfirm.set(true);
  }

  cancelDelete() {
    this.showDeleteConfirm.set(false);
  }

  deleteRole() {
    if (!this.role || this.deleting()) return;

    this.deleting.set(true);

    this.roleService.deleteRole(this.role.id).subscribe({
      next: () => {
        this.toast.notify({
          message: 'Rol eliminado correctamente',
          type: 'success',
          duration: 3000,
        });
        
        this.showDeleteConfirm.set(false);
        this.deleting.set(false);
        this.roleDeleted.emit(this.role!.id);
      },
      error: (error) => {
        console.error('Error deleting role:', error);
        this.toast.notify({
          message: error.error?.message || 'Error al eliminar el rol',
          type: 'error',
          duration: 5000,
        });
        this.deleting.set(false);
      }
    });
  }
}