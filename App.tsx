import PawchioApp from './src/PawchioApp';
import { initCrashReporting, wrapRootComponent } from './src/lib/crashReporting';

initCrashReporting();

export default wrapRootComponent(PawchioApp);
