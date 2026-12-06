import { describe, it, expect, beforeEach } from 'vitest';
import { useAppStore } from '../state/appState';

let counter = 0;
const revoked: string[] = [];

const urlApi = URL as unknown as {
  createObjectURL?: (file: Blob) => string;
  revokeObjectURL?: (url: string) => void;
};

function image(name: string): File {
  return new File(['pixels'], name, { type: 'image/png' });
}

beforeEach(() => {
  counter = 0;
  revoked.length = 0;
  useAppStore.setState({ mediaOverrides: {} });
  urlApi.createObjectURL = () => `blob:img-${++counter}`;
  urlApi.revokeObjectURL = (url: string) => {
    revoked.push(url);
  };
});

describe('registerMedia', () => {
  it('registers an image under its lowercased file name', () => {
    useAppStore.getState().registerMedia([{ file: image('Logo.PNG') }]);
    expect(useAppStore.getState().mediaOverrides).toEqual({ 'logo.png': 'blob:img-1' });
    expect(counter).toBe(1);
  });

  it('shares one blob url across several reference names', () => {
    useAppStore
      .getState()
      .registerMedia([{ file: image('shot.webp'), names: ['shot.webp', 'images/pic.png'] }]);
    expect(useAppStore.getState().mediaOverrides).toEqual({
      'shot.webp': 'blob:img-1',
      'images/pic.png': 'blob:img-1',
    });
    expect(counter).toBe(1);
  });

  it('revokes the previous url when a name is replaced', () => {
    useAppStore.getState().registerMedia([{ file: image('a.png') }]);
    useAppStore.getState().registerMedia([{ file: image('a.png') }]);
    expect(useAppStore.getState().mediaOverrides).toEqual({ 'a.png': 'blob:img-2' });
    expect(revoked).toEqual(['blob:img-1']);
  });

  it('keeps a replaced url that another name still points at', () => {
    useAppStore.getState().registerMedia([{ file: image('a.png'), names: ['a.png', 'b.png'] }]);
    useAppStore.getState().registerMedia([{ file: image('a.png'), names: ['a.png'] }]);
    expect(useAppStore.getState().mediaOverrides).toEqual({
      'a.png': 'blob:img-2',
      'b.png': 'blob:img-1',
    });
    expect(revoked).toEqual([]);
  });

  it('does nothing for an empty list', () => {
    useAppStore.getState().registerMedia([]);
    expect(useAppStore.getState().mediaOverrides).toEqual({});
    expect(counter).toBe(0);
  });
});
