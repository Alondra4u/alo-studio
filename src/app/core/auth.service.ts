import { Injectable, computed, signal } from '@angular/core';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase.client';

export interface SignInResult {
  ok: boolean;
  message?: string;
}

@Injectable({ providedIn: 'root' })
export class AuthService {
  readonly session = signal<Session | null>(null);
  readonly isAdmin = signal(false);
  readonly email = computed(() => this.session()?.user.email ?? '');

  private readonly ready: Promise<void>;

  constructor() {
    this.ready = this.init();
  }

  /** Espera a saber si hay sesión y si esa cuenta es administradora. */
  async whenReady(): Promise<void> {
    await this.ready;
  }

  async signIn(email: string, password: string): Promise<SignInResult> {
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });

    if (error || !data.session) {
      const message =
        error?.message === 'Invalid login credentials'
          ? 'Correo o contraseña incorrectos.'
          : 'No se pudo iniciar sesión. Inténtalo de nuevo.';
      return { ok: false, message };
    }

    await this.applySession(data.session);

    if (!this.isAdmin()) {
      await this.signOut();
      return { ok: false, message: 'Esta cuenta no tiene permiso de administración.' };
    }
    return { ok: true };
  }

  async signOut(): Promise<void> {
    await supabase.auth.signOut();
    this.session.set(null);
    this.isAdmin.set(false);
  }

  private async init(): Promise<void> {
    const { data } = await supabase.auth.getSession();
    await this.applySession(data.session);

    supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION') return;
      if (event === 'TOKEN_REFRESHED') {
        this.session.set(session);
        return;
      }
      // No se llama a Supabase dentro de este aviso (puede bloquearse): se difiere.
      setTimeout(() => void this.applySession(session), 0);
    });
  }

  private async applySession(session: Session | null): Promise<void> {
    this.session.set(session);

    if (!session) {
      this.isAdmin.set(false);
      return;
    }

    // La base de datos responde si esta cuenta está en la tabla de administradores.
    const { data, error } = await supabase.rpc('is_admin');
    this.isAdmin.set(!error && data === true);
  }
}