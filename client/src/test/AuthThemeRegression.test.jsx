import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { ToastProvider } from '../context/ToastContext';
import { AuthProvider } from '../context/AuthContext';
import { AppErrorBoundary } from '../App';
import { ForcePasswordChangePage } from '../pages/ForcePasswordChangePage';
import { api } from '../services/api';

function ThemeSwitchHarness() {
  const { theme, toggleTheme } = useTheme();
  return (
    <div>
      <span data-testid="theme-value">{theme}</span>
      <button type="button" onClick={toggleTheme}>
        Switch Theme
      </button>
    </div>
  );
}

function ExplodingChild() {
  throw new Error('Sensitive stack boom');
}

afterEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});

describe('Auth, ThemeContext & ErrorBoundary Regressions (DEF-005 & DEF-009)', () => {
  it('DEF-009: persists theme toggles across light/dark without triggering redundant /auth/me calls', async () => {
    localStorage.setItem('taskflow_theme', 'dark');
    const getSpy = vi.spyOn(api, 'get').mockResolvedValue({
      data: { data: { user: { id: 'u-1', name: 'Test User', themePreference: 'dark' } } },
    });

    render(
      <ThemeProvider>
        <AuthProvider>
          <ThemeSwitchHarness />
        </AuthProvider>
      </ThemeProvider>
    );

    await waitFor(() => expect(getSpy).toHaveBeenCalledTimes(1));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');

    fireEvent.click(screen.getByRole('button', { name: /Switch Theme/i }));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(localStorage.getItem('taskflow_theme')).toBe('light');

    fireEvent.click(screen.getByRole('button', { name: /Switch Theme/i }));
    expect(screen.getByTestId('theme-value')).toHaveTextContent('dark');
    expect(localStorage.getItem('taskflow_theme')).toBe('dark');

    // Theme changes must never re-fetch /auth/me
    expect(getSpy).toHaveBeenCalledTimes(1);
  });

  it('DEF-009: AppErrorBoundary renders safe recovery UI without exposing error stack details', () => {
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

    render(
      <ThemeProvider>
        <AppErrorBoundary>
          <ExplodingChild />
        </AppErrorBoundary>
      </ThemeProvider>
    );

    expect(screen.getByRole('alert')).toHaveTextContent(/Something went wrong/i);
    expect(screen.queryByText(/Sensitive stack boom/i)).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Reload Workspace/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Return to Login/i })).toHaveAttribute('href', '/login');
    consoleSpy.mockRestore();
  });

  it('DEF-005: navigates cleanly to /login on Sign Out from ForcePasswordChangePage even if logout request fails', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      data: {
        data: {
          user: { id: 'u-1', name: 'New Hire', mustChangePassword: true },
        },
      },
    });
    const postSpy = vi.spyOn(api, 'post').mockRejectedValue(new Error('Expired session'));

    render(
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <MemoryRouter
              initialEntries={['/force-password-change']}
              future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
            >
              <Routes>
                <Route path="/force-password-change" element={<ForcePasswordChangePage />} />
                <Route path="/login" element={<div>Login Screen Landed</div>} />
              </Routes>
            </MemoryRouter>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
    );

    const signOutBtn = await screen.findByRole('button', { name: /Sign Out/i });
    fireEvent.click(signOutBtn);

    expect(await screen.findByText('Login Screen Landed')).toBeInTheDocument();
    expect(postSpy).toHaveBeenCalledWith('/auth/logout');
  });
});
