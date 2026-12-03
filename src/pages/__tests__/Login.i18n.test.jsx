import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, test, vi } from 'vitest';
import Login from '../Login';
import { LanguageProvider } from '../../context/LanguageContext';

vi.mock('../../context/AuthContext', () => ({
  useAuth: () => ({
    user: null,
    login: vi.fn().mockResolvedValue(true),
  }),
}));

test('renders localized login title and sign-in button for Japanese language', () => {
  render(
    <MemoryRouter>
      <LanguageProvider initialLanguage="ja">
        <Login />
      </LanguageProvider>
    </MemoryRouter>
  );

  expect(screen.getByRole('heading', { name: 'RFQ 管理システム' })).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'サインイン' })).toBeInTheDocument();
});
