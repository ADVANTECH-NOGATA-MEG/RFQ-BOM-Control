import { describe, expect, test } from 'vitest';
import { resolveForecastUrl } from '../forecastLink';

describe('resolveForecastUrl', () => {
  test('uses the configured URL', () => {
    expect(resolveForecastUrl({ VITE_FORECAST_URL: 'http://fc-server:5190/#/login', PROD: true }, 'rfq-server'))
      .toBe('http://fc-server:5190/#/login');
  });
  test('dev server falls back to the local forecast instance', () => {
    expect(resolveForecastUrl({ DEV: true }, '127.0.0.1')).toBe('http://127.0.0.1:5190/#/login');
  });
  test('production without configuration is "not configured", never 127.0.0.1', () => {
    expect(resolveForecastUrl({ PROD: true }, 'rfq-server')).toBe('');
  });
  test('production rejects a loopback URL when users open the site from another PC', () => {
    expect(resolveForecastUrl({ VITE_FORECAST_URL: 'http://127.0.0.1:5190', PROD: true }, 'rfq-server')).toBe('');
    expect(resolveForecastUrl({ VITE_FORECAST_URL: 'http://localhost:5190', PROD: true }, '10.0.0.5')).toBe('');
  });
  test('loopback URL is allowed when the page itself is opened on the server', () => {
    expect(resolveForecastUrl({ VITE_FORECAST_URL: 'http://127.0.0.1:5190', PROD: true }, 'localhost')).toBe('http://127.0.0.1:5190');
  });
});
