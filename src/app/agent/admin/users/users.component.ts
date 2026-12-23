import { SkeletonComponent } from '../../../shared/components/skeleton/skeleton.component';
import { GaragePermissionOption } from '../../../shared/models/user.model';
import { passwordPolicyValidators } from '../../../shared/validators/password-policy.validator';
import { ConfirmationService } from '../../../shared/components/confirmation/confirmation.service';
import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { UserManagementService } from '../user-management.service';
import { GarageService } from '../../../services/garage.service';
import { UserModel, extractContent } from '../../../shared/models/index';
import { AlertComponent } from '../../../shared/components/alert/alert.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { BasePaginatedComponent } from '../../../shared/components/base-paginated.component';
import { PhoneInputComponent } from '../../../shared/components/phone-input/phone-input.component';
import { LucideSearch, LucidePlus, LucidePencil, LucideTrash2, LucideX, LucideUser, LucideCheck, LucideArchive, LucideArchiveRestore, LucideUsers, LucideEye, LucideEyeOff } from '@lucide/angular';
import { AuthService } from '../../../core/services/auth.service';

const ROLES = ['SUPER_AGENT', 'MASTER', 'AGENT', 'CHEF_ATELIER', 'AGENT_MAGASIN'] as const;

const ROLE_PREFIX: Record<string, string> = {
  SUPER_AGENT: 'SAD',
  MASTER: 'MAS',
  AGENT: 'AGT',
  CHEF_ATELIER: 'CHF',
  AGENT_MAGASIN: 'MAG',
};

@Component({
  selector: 'app-users',
  standalone: true,
  imports: [SkeletonComponent, FormsModule, ReactiveFormsModule, AlertComponent, PaginationComponent, PhoneInputComponent, LucideSearch, LucidePlus, LucidePencil, LucideTrash2, LucideX, LucideArchive, LucideArchiveRestore, LucideUsers, LucideEye, LucideEyeOff],
  templateUrl: './users.component.html',
})
export class UsersComponent extends BasePaginatedComponent implements OnInit {
  private confirmation = inject(ConfirmationService);

  private cdr = inject(ChangeDetectorRef);
  private fb = inject(FormBuilder);
  private userService = inject(UserManagementService);
  private garageService = inject(GarageService);
  private authService = inject(AuthService);
  
  get isSuperAgent(): boolean { return this.authService.getRole() === 'ROLE_SUPER_AGENT'; }

  users: UserModel[] = [];
  filtered: UserModel[] = [];
  garages: any[] = [];
  allUsersForMatricule: UserModel[] = [];
  loading = false;
  saving = false;
  successMessage = '';
  errorMessage = '';

  showModal = false;
  isNew = false;
  editingId: number | null = null;
  permissionCatalog: GaragePermissionOption[] = [];
  permissionGroups: { label: string; options: GaragePermissionOption[] }[] = [];
  permissionOverrides: Record<string, boolean> = {};
  editPermissions = false;
  permissionSearch = '';
  selectedPermissionGroup = '';

  get visiblePermissionGroups(): { label: string; options: GaragePermissionOption[] }[] {
    const term = this.permissionSearch.trim().toLocaleLowerCase('fr');
    return this.permissionGroups
      .map(group => ({
        ...group,
        options: group.options.filter(permission => !term
          || permission.label.toLocaleLowerCase('fr').includes(term)
          || permission.group.toLocaleLowerCase('fr').includes(term)
          || permission.id.toLocaleLowerCase('fr').includes(term))
      }))
      .filter(group => group.options.length > 0);
  }

  get displayedPermissionGroups(): { label: string; options: GaragePermissionOption[] }[] {
    if (this.permissionSearch.trim()) return this.visiblePermissionGroups;
    const selected = this.permissionGroups.find(group => group.label === this.selectedPermissionGroup)
      ?? this.permissionGroups[0];
    return selected ? [selected] : [];
  }

  get customPermissionCount(): number { return Object.keys(this.permissionOverrides).length; }

  groupCustomCount(options: GaragePermissionOption[]): number {
    return options.filter(permission => this.permissionOverrides[permission.id] !== undefined).length;
  }

  groupAllowedCount(options: GaragePermissionOption[]): number {
    const role = this.form.controls.role.value ?? '';
    return options.filter(permission => this.permissionOverrides[permission.id]
      ?? permission.defaultRoles.includes(role)).length;
  }

  permissionSelection(permission: GaragePermissionOption): string {
    const override = this.permissionOverrides[permission.id];
    return override === undefined ? 'default' : override ? 'allow' : 'deny';
  }

  setPermission(id: string, value: string): void {
    if (value === 'default') {
      delete this.permissionOverrides[id];
    } else {
      this.permissionOverrides[id] = value === 'allow';
    }
  }

  resetPermissionGroup(options: GaragePermissionOption[]): void {
    for (const permission of options) delete this.permissionOverrides[permission.id];
  }

  resetAllPermissions(): void {
    this.permissionOverrides = {};
  }

  canGrant(permission: GaragePermissionOption): boolean {
    const role = this.form.controls.role.value ?? '';
    return (!permission.globalWrite || permission.defaultRoles.includes(role))
      && (this.isSuperAgent || this.authService.hasPermission(permission.id));
  }

  showPassword = false;
  showConfirmPassword = false;

  get roles(): readonly string[] {
    return this.isSuperAgent ? ROLES : ROLES.filter(role => role !== 'SUPER_AGENT' && role !== 'MASTER');
  }

  canManage(user: UserModel): boolean {
    const role = this.effectiveRole(user);
    return this.isSuperAgent || (role !== 'SUPER_AGENT' && role !== 'MASTER');
  }

  private isGarageRole(role: string): boolean {
    return (ROLES as readonly string[]).includes(role);
  }

  form = this.fb.group({
    matricule: [{ value: '', disabled: true }, Validators.required],
    phone: ['', Validators.required],
    username: ['', Validators.required],
    firstName: ['', Validators.required],
    lastName: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: [''],
    confirmPassword: [''],
    role: ['AGENT', Validators.required],
    garageId: [null as number | null],
  });

  get generatedMatricule(): string {
    return this.form.getRawValue().matricule ?? '';
  }

  ngOnInit() {
    this.loadData();
    this.loadGarages();
    this.userService.getGaragePermissions().subscribe({
      next: permissions => {
        this.permissionCatalog = permissions;
        const groups = new Map<string, GaragePermissionOption[]>();
        for (const permission of permissions) {
          const options = groups.get(permission.group) ?? [];
          options.push(permission);
          groups.set(permission.group, options);
        }
        this.permissionGroups = [...groups].map(([label, options]) => ({ label, options }));
        this.selectedPermissionGroup ||= this.permissionGroups[0]?.label ?? '';
        this.cdr.markForCheck();
      },
      error: () => {
        this.errorMessage = 'Impossible de charger les droits personnalisables.';
        this.cdr.markForCheck();
      }
    });
  }

  loadData() {
    this.loadUsers();
  }

  loadGarages() {
    if (this.isSuperAgent) {
      this.garageService.getAll().subscribe({
        next: (data) => this.garages = extractContent(data),
        error: (err) => console.error('Erreur lors du chargement des garages', err)
      });
    }
  }

  loadUsers() {
    this.loading = true;
    this.userService.getAll(this.getPageParams()).subscribe({
      next: (data) => {
        const list = this.applyPageResponse<UserModel>(data);
        this.users = list;
        this.applyFilter();
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.users = [];
        this.filtered = [];
        this.totalElements = 0;
        this.serverTotalPages = 1;
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  private nextMatricule(prefix: string): string {
    const p = `${prefix}-`;
    const source = this.allUsersForMatricule.length > 0 ? this.allUsersForMatricule : this.users;
    const nums = source
      .map(u => u.matricule?.startsWith(p) ? parseInt(u.matricule.slice(p.length), 10) : NaN)
      .filter(n => !isNaN(n));
    const next = nums.length > 0 ? Math.max(...nums) + 1 : 1;
    return `${p}${String(next).padStart(5, '0')}`;
  }

  private refreshMatricule() {
    const role = this.form.get('role')?.value ?? 'AGENT';
    const prefix = ROLE_PREFIX[role] ?? 'USR';
    this.form.get('matricule')?.setValue(this.nextMatricule(prefix));
  }

  applyFilter() {
    let data = this.users;
    if (this.searchTerm) {
      const term = this.searchTerm.toLowerCase();
      data = data.filter(u =>
        `${u.firstName} ${u.lastName}`.toLowerCase().includes(term) ||
        u.email?.toLowerCase().includes(term) ||
        u.matricule?.toLowerCase().includes(term) ||
        u.username?.toLowerCase().includes(term)
      );
    }
    this.filtered = data;
  }

  // onSearch is inherited from BasePaginatedComponent

  get paged(): UserModel[] {
    return this.filtered;
  }

  openCreate() {
    this.isNew = true;
    this.editingId = null;
    this.editPermissions = true;
    this.permissionOverrides = {};
    this.permissionSearch = '';
    this.form.reset({ role: 'AGENT', garageId: null });
    this.form.get('password')?.setValidators([Validators.required, ...passwordPolicyValidators()]);
    this.form.get('password')?.updateValueAndValidity();
    this.userService.getAllUnpaged().subscribe({
      next: (users) => {
        this.allUsersForMatricule = extractContent<UserModel>(users);
        this.refreshMatricule();
      },
      error: () => this.refreshMatricule()
    });
    this.form.get('role')?.valueChanges.subscribe(() => this.refreshMatricule());
    this.showModal = true;
  }

  openEdit(user: UserModel) {
    this.isNew = false;
    this.editingId = user.id;
    // Older API payloads may omit the persistence discriminator. The role is
    // sufficient to recognize a garage account and keep its defaults intact.
    this.editPermissions = user.type === 'AGENT' || this.isGarageRole(this.effectiveRole(user));
    this.permissionOverrides = { ...(user.permissionOverrides ?? {}) };
    this.permissionSearch = '';
    this.form.get('password')?.clearValidators();
    this.form.get('password')?.updateValueAndValidity();
    this.form.patchValue({
      matricule: user.matricule,
      phone: user.phone,
      username: user.username,
      firstName: user.firstName,
      lastName: user.lastName,
      email: user.email,
      password: '',
      role: this.effectiveRole(user) || 'AGENT',
      garageId: user.garage?.id || null,
    });
    this.showModal = true;
  }

  closeModal() {
    this.showModal = false;
    this.form.reset({ role: 'AGENT', garageId: null });
    this.errorMessage = '';
  }

  save() {
    const raw = this.form.getRawValue();
    const editControls = ['phone', 'firstName', 'lastName', 'email', 'role'];
    const createControls = [...editControls, 'username', 'password'];
    const requiredKeys = this.isNew ? createControls : editControls;
    const anyEmpty = requiredKeys.some(k => !raw[k as keyof typeof raw]);
    if (anyEmpty || this.saving) {
      this.form.markAllAsTouched();
      return;
    }
    if (this.isNew && raw.password !== raw.confirmPassword) {
      this.errorMessage = 'Les mots de passe ne correspondent pas.';
      return;
    }
    this.saving = true;

    if (this.isNew) {
      const payload = { ...raw, type: 'AGENT', permissionOverrides: this.permissionOverrides } as any;
      if (!payload.garageId) delete payload.garageId;
      this.userService.create(payload).subscribe({
        next: () => { this.saving = false; this.showSuccess('Utilisateur créé avec succès !'); this.closeModal(); this.loadUsers(); },
        error: (err: any) => { this.saving = false; this.errorMessage = this.parseError(err); }
      });
    } else {
      const payload: any = { phone: raw.phone, firstName: raw.firstName, lastName: raw.lastName, email: raw.email, role: raw.role };
      if (raw.garageId) payload.garageId = raw.garageId;
      if (this.editPermissions && this.permissionCatalog.length > 0) {
        payload.permissionOverrides = this.permissionOverrides;
      }
      this.userService.update(this.editingId!, payload as any).subscribe({
        next: () => { this.saving = false; this.showSuccess('Utilisateur modifié avec succès !'); this.closeModal(); this.loadUsers(); },
        error: (err: any) => { this.saving = false; this.errorMessage = this.parseError(err); }
      });
    }
  }

  archive(user: UserModel) {
    this.userService.archive(user.id).subscribe({
      next: () => { this.showSuccess('Utilisateur archivé.'); this.loadUsers(); }
    });
  }

  unarchive(user: UserModel) {
    this.userService.unarchive(user.id).subscribe({
      next: () => { this.showSuccess('Utilisateur désarchivé.'); this.loadUsers(); }
    });
  }

  toggleStatus(user: UserModel) {
    this.userService.toggleStatus(user.id).subscribe({
      next: (updated) => {
        this.showSuccess(updated.enabled ? 'Utilisateur activé.' : 'Utilisateur désactivé.');
        this.loadUsers();
      },
      error: (err: any) => { this.errorMessage = err.error?.message || 'Erreur lors du changement de statut.'; }
    });
  }

  async deleteUser(user: UserModel) {
    if (!await this.confirmation.confirm(`Supprimer ${user.firstName} ${user.lastName} ? Cette action est irréversible.`)) return;
    this.userService.delete(user.id).subscribe({
      next: () => { this.showSuccess('Utilisateur supprimé.'); this.loadUsers(); },
      error: (err: any) => { this.errorMessage = err.error?.message || 'Erreur lors de la suppression.'; }
    });
  }

  effectiveRole(user: UserModel): string {
    if (user.role) return user.role;
    const auth = user.authorities?.[0]?.authority;
    return auth ? auth.replace(/^ROLE_/, '') : '';
  }

  roleLabel(roleOrUser: string | UserModel | undefined): string {
    const labels: Record<string, string> = {
      SUPER_AGENT: 'Super Agent',
      MASTER: 'Master',
      AGENT: 'Agent',
      CHEF_ATELIER: 'Chef Atelier',
      AGENT_MAGASIN: 'Agent Magasin',
      TECHNICIEN: 'Technicien',
      CLIENT: 'Client',
    };
    const role = typeof roleOrUser === 'object' && roleOrUser !== null
      ? this.effectiveRole(roleOrUser)
      : roleOrUser;
    return role ? (labels[role] ?? role) : '–';
  }

  private parseError(err: any): string {
    const raw: string = err?.error?.message ?? (typeof err?.error === 'string' ? err.error : '');
    if (!raw) return 'Une erreur est survenue.';
    const lower = raw.toLowerCase();
    if (lower.includes('email') && (lower.includes('déjà') || lower.includes('already') || lower.includes('duplicate') || lower.includes('unique'))) return 'Cet email est déjà utilisé par un autre compte.';
    if ((lower.includes('username') || lower.includes('identifiant')) && (lower.includes('déjà') || lower.includes('already'))) return 'Cet identifiant est déjà utilisé par un autre compte.';
    if (lower.includes('phone') || lower.includes('téléphone')) return 'Ce numéro de téléphone est déjà utilisé.';
    if (lower.includes('matricule')) return 'Ce matricule est déjà utilisé.';
    if (lower.includes('duplicate') || lower.includes('unique') || lower.includes('constraint') || lower.includes('23505')) return 'Une valeur unique (email, identifiant ou téléphone) est déjà utilisée par un autre compte.';
    if (raw.length < 200 && !raw.includes('Exception') && !raw.includes('Statement')) return raw;
    return 'Une erreur est survenue lors de la création.';
  }

  private showSuccess(msg: string) {
    this.successMessage = msg;
    this.errorMessage = '';
    setTimeout(() => this.successMessage = '', 3500);
  }

  get f() { return this.form.controls; }
}
