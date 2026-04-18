import React from "react";
import { Link } from "wouter";
import { Tv, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

interface LayoutProps {
  children: React.ReactNode;
  searchQuery?: string;
  onSearchChange?: (query: string) => void;
}

export function Layout({ children, searchQuery, onSearchChange }: LayoutProps) {
  return (
    <div className="min-h-[100dvh] bg-background text-foreground flex flex-col">
      <header className="sticky top-0 z-50 w-full border-b border-border bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
        <div className="px-4 md:px-6 flex h-16 items-center gap-4">
          <Link href="/" className="flex items-center gap-2 shrink-0" data-testid="link-home-logo">
            <div className="bg-primary p-1.5 rounded-md">
              <Tv className="w-5 h-5 text-primary-foreground" />
            </div>
            <span className="font-bold text-lg tracking-tight hidden sm:inline">ENAWII TV</span>
          </Link>

          {onSearchChange !== undefined && (
            <div className="relative hidden md:flex flex-1 max-w-sm ml-2">
              <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                type="search"
                placeholder="Search channels..."
                className="pl-8 bg-secondary/50 border-none h-9"
                value={searchQuery ?? ""}
                onChange={(e) => onSearchChange(e.target.value)}
                data-testid="input-search-desktop"
              />
            </div>
          )}
        </div>
      </header>

      <main className="flex-1 overflow-hidden">
        {children}
      </main>
    </div>
  );
}
