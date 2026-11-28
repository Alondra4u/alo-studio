import { Component, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/auth.service';

@Component({
  selector: 'app-admin-login',
  imports: [RouterLink],
  templateUrl: './admin-login.html',
  styleUrl: './admin-login.css',
})
export class AdminLogin {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  protected readonly email = signal('');
  protected readonly password = signal('');
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  constructor() {
    // Si ya hay una sesión de administradora, entra directo al panel.
    void this.auth.whenReady().then(() => {
      if (this.auth.isAdmin()) {
        void this.router.navigate(['/admin']);
      }
    });
  }

  protected onEmail(event: Event): void {
    this.email.set((event.target as HTMLInputElement).value);
  }

  protected onPassword(event: Event): void {
    this.password.set((event.target as HTMLInputElement).value);
  }

  protected async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.busy()) return;

    const email = this.email().trim();
    if (!email || !this.password()) {
      this.error.set('Escribe tu correo y tu contraseña.');
      return;
    }

    this.busy.set(true);
    this.error.set('');

    const result = await this.auth.signIn(email, this.password());
    this.busy.set(false);

    if (result.ok) {
      await this.router.navigate(['/admin']);
    } else {
      this.error.set(result.message ?? 'No se pudo iniciar sesión.');
      this.password.set('');
    }
  }
}