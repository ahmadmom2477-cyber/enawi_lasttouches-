import { Switch, Route, Router as WouterRouter } from "wouter";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster } from "@/components/ui/toaster";
import { TooltipProvider } from "@/components/ui/tooltip";
import { useEffect, useState, createContext, useContext } from "react";
import { Tv } from "lucide-react";
import NotFound from "@/pages/not-found";
import { Home } from "@/pages/home";
import { Watch } from "@/pages/watch";
import { Epg } from "@/pages/epg";
import { isTVLikely, applyTVMode, enableSpatialNav } from "@/lib/tv-mode";

const queryClient = new QueryClient();

// Context so any component can know we're in TV mode
export const TVModeContext = createContext(false);
export const useTVMode = () => useContext(TVModeContext);

function Router() {
  return (
    <Switch>
      <Route path="/" component={Home} />
      <Route path="/watch/:streamId" component={Watch} />
      <Route path="/epg/:streamId" component={Epg} />
      <Route component={NotFound} />
    </Switch>
  );
}

function App() {
  const [tvMode, setTVMode] = useState(false);

  // Detect TV on mount and toggle class on <html>
  useEffect(() => {
    const detected = isTVLikely();
    setTVMode(detected);
    applyTVMode(detected);
  }, []);

  // Enable spatial D-pad navigation when in TV mode
  useEffect(() => {
    if (!tvMode) return;
    const cleanup = enableSpatialNav(document.body);
    return cleanup;
  }, [tvMode]);

  return (
    <TVModeContext.Provider value={tvMode}>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider>
          <WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, "")}>
            <Router />
          </WouterRouter>
          <Toaster />

          {/* TV mode badge + toggle */}
          <TVModeToggle tvMode={tvMode} onToggle={(v) => { setTVMode(v); applyTVMode(v); }} />
        </TooltipProvider>
      </QueryClientProvider>
    </TVModeContext.Provider>
  );
}

function TVModeToggle({ tvMode, onToggle }: { tvMode: boolean; onToggle: (v: boolean) => void }) {
  return (
    <button
      onClick={() => onToggle(!tvMode)}
      title={tvMode ? "Disable TV Mode" : "Enable TV Mode (for Smart TVs)"}
      className={`fixed bottom-4 right-4 z-50 flex items-center gap-2 px-3 py-2 rounded-full text-xs font-semibold shadow-lg transition-all duration-200 cursor-pointer ${
        tvMode
          ? "bg-blue-600 text-white ring-2 ring-blue-400"
          : "bg-black/60 text-white/60 hover:bg-black/80 hover:text-white"
      }`}
    >
      <Tv className="w-4 h-4" />
      {tvMode ? "TV Mode ON" : "TV Mode"}
    </button>
  );
}

export default App;
