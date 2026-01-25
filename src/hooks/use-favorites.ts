'use client';
import { useState, useEffect, useCallback } from 'react';

const FAVORITES_KEY = 'onbuch_favorites';

const getFavoritesFromStorage = (): string[] => {
  // localStorage is only available on the client
  if (typeof window === 'undefined') {
    return [];
  }
  try {
    const item = window.localStorage.getItem(FAVORITES_KEY);
    return item ? JSON.parse(item) : [];
  } catch (error) {
    console.error('Error reading favorites from localStorage', error);
    return [];
  }
};

export const useFavorites = () => {
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);

  useEffect(() => {
    // Load favorites from localStorage on initial client-side render
    setFavoriteIds(getFavoritesFromStorage());
  }, []);

  const updateFavoritesInStorage = (ids: string[]) => {
    try {
      window.localStorage.setItem(FAVORITES_KEY, JSON.stringify(ids));
    } catch (error) {
      console.error('Error saving favorites to localStorage', error);
    }
  };

  const addFavorite = useCallback((epreuveId: string) => {
    setFavoriteIds(prevIds => {
      if (prevIds.includes(epreuveId)) return prevIds;
      const newIds = [...prevIds, epreuveId];
      updateFavoritesInStorage(newIds);
      return newIds;
    });
  }, []);

  const removeFavorite = useCallback((epreuveId: string) => {
    setFavoriteIds(prevIds => {
      const newIds = prevIds.filter(id => id !== epreuveId);
      updateFavoritesInStorage(newIds);
      return newIds;
    });
  }, []);

  return { favoriteIds, addFavorite, removeFavorite };
};
