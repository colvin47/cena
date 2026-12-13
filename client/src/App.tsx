import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import NotFound from "@/pages/NotFound";
import { Route, Switch } from "wouter";
import ErrorBoundary from "./components/ErrorBoundary";
import { ThemeProvider } from "./contexts/ThemeContext";
import Home from "./pages/Home";
import Legal from "./pages/Legal";
import VerifyBandEmail from "./pages/VerifyBandEmail";

function Router() {
  // make sure to consider if you need authentication for certain routes
  return (
    <Switch>
      <Route path={"/"} component={Home} />
      <Route path={"/buscar"} component={Home} />
      <Route path={"/eventos"} component={Home} />
      <Route path={"/biblioteca"} component={Home} />
      <Route path="/perfil" component={Home} />
      <Route path="/artistas/:handle" component={Home} />
      <Route path="/faixas/:id" component={Home} />
      <Route path="/eventos/:id" component={Home} />
      <Route path="/playlists/:id" component={Home} />
      <Route path="/enviar" component={Home} />
      <Route path="/verificar-email" component={VerifyBandEmail} />
      <Route path="/termos" component={Legal} />
      <Route path="/privacidade" component={Legal} />
      <Route path="/comunidade" component={Legal} />
      <Route path="/direitos" component={Legal} />
      <Route path="/contato" component={Legal} />
      <Route path={"/404"} component={NotFound} />
      {/* Final fallback route */}
      <Route component={NotFound} />
    </Switch>
  );
}

// NOTE: About Theme
// - First choose a default theme according to your design style (dark or light bg), than change color palette in index.css
//   to keep consistent foreground/background color across components
// - If you want to make theme switchable, pass `switchable` ThemeProvider and use `useTheme` hook

function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider
        defaultTheme="dark"
      >
        <TooltipProvider>
          <Toaster />
          <Router />
        </TooltipProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
