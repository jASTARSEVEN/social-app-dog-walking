declare global {
  interface Window {
    __pawchioGoogleMapsInit?: () => void;
    __pawchioGoogleMapsPromise?: Promise<any>;
    google?: {
      maps?: any;
    };
  }
}

const googleMapsApiKey =
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY ??
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_ANDROID_API_KEY ??
  process.env.EXPO_PUBLIC_GOOGLE_MAPS_IOS_API_KEY ??
  '';

export function getGoogleMapsApiKey() {
  return googleMapsApiKey;
}

export function loadGoogleMaps(apiKey = googleMapsApiKey) {
  if (typeof window === 'undefined') {
    return Promise.reject(new Error('Google Maps is only available in the browser.'));
  }

  if (!apiKey.trim()) {
    return Promise.reject(
      new Error('Add EXPO_PUBLIC_GOOGLE_MAPS_WEB_API_KEY to use Google Maps on web.'),
    );
  }

  if (window.google?.maps) {
    return Promise.resolve(window.google.maps);
  }

  if (window.__pawchioGoogleMapsPromise) {
    return window.__pawchioGoogleMapsPromise;
  }

  window.__pawchioGoogleMapsPromise = new Promise((resolve, reject) => {
    window.__pawchioGoogleMapsInit = () => {
      if (window.google?.maps) {
        resolve(window.google.maps);
        return;
      }

      reject(new Error('Google Maps finished loading, but the Maps API is unavailable.'));
    };

    const existingScript = document.getElementById(
      'pawchio-google-maps-script',
    ) as HTMLScriptElement | null;

    if (existingScript) {
      existingScript.addEventListener('error', () => {
        reject(new Error('Could not load the Google Maps script.'));
      });
      return;
    }

    const script = document.createElement('script');
    script.id = 'pawchio-google-maps-script';
    script.async = true;
    script.defer = true;
    script.src =
      `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}` +
      '&libraries=places&v=weekly&loading=async&callback=__pawchioGoogleMapsInit';
    script.onerror = () => {
      reject(new Error('Could not load the Google Maps script.'));
    };
    document.head.appendChild(script);
  });

  return window.__pawchioGoogleMapsPromise;
}
