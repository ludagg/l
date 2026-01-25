'use client';

import * as React from 'react';
import { ChevronsUpDown, X, Check } from 'lucide-react';

import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { PREDEFINED_TAGS } from '@/lib/tags';

interface TagFilterProps {
  selectedTags: string[];
  onChange: (tags: string[]) => void;
}

const MAX_SELECTED_TAGS = 10;

export default function TagFilter({ selectedTags, onChange }: TagFilterProps) {
  const [open, setOpen] = React.useState(false);

  const handleSelect = (tagName: string) => {
    if (selectedTags.length < MAX_SELECTED_TAGS) {
      onChange([...selectedTags, tagName]);
    }
  };

  const handleUnselect = (tagName: string) => {
    onChange(selectedTags.filter((t) => t !== tagName));
  };

  const sortedTags = React.useMemo(() => {
    return [...PREDEFINED_TAGS].sort((a, b) => a.localeCompare(b));
  }, []);

  return (
    <div className="space-y-2">
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
            <Button
                variant="outline"
                role="combobox"
                aria-expanded={open}
                className="w-full justify-between h-auto min-h-[44px]"
            >
                <div className="flex flex-wrap items-center gap-1">
                    {selectedTags.length > 0 ? (
                        <>
                        {selectedTags.map((tag) => (
                            <Badge
                                variant="secondary"
                                key={tag}
                                className="mr-1 cursor-pointer"
                                onClick={(e) => {
                                    e.stopPropagation(); // prevent popover from opening/closing
                                    handleUnselect(tag);
                                }}
                            >
                                {tag}
                                <X className="ml-1 h-3 w-3" />
                            </Badge>
                        ))}
                        </>
                    ) : (
                        <span className="text-muted-foreground font-normal">Filtrer par tags...</span>
                    )}
                </div>
                <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
            </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[--radix-popover-trigger-width] p-0">
            <Command>
                <CommandInput placeholder="Rechercher un tag..." />
                <CommandList>
                <CommandEmpty>Aucun tag trouvé.</CommandEmpty>
                <CommandGroup>
                    {sortedTags.map((tag) => {
                        const isSelected = selectedTags.includes(tag);
                        return (
                            <CommandItem
                                key={tag}
                                value={tag}
                                onSelect={() => {
                                    if (isSelected) {
                                    handleUnselect(tag);
                                    } else {
                                    handleSelect(tag);
                                    }
                                }}
                                disabled={!isSelected && selectedTags.length >= MAX_SELECTED_TAGS}
                            >
                                <div className={cn(
                                    "mr-2 flex h-4 w-4 items-center justify-center rounded-sm border border-primary",
                                    isSelected
                                    ? "bg-primary text-primary-foreground"
                                    : "opacity-50 [&_svg]:invisible"
                                )}>
                                    <Check className="h-4 w-4" />
                                </div>
                                <span>{tag}</span>
                            </CommandItem>
                        )
                    })}
                </CommandGroup>
                {selectedTags.length > 0 && (
                    <>
                    <CommandSeparator />
                    <CommandGroup>
                        <CommandItem
                            onSelect={() => onChange([])}
                            className="justify-center text-center"
                        >
                            Tout effacer
                        </CommandItem>
                    </CommandGroup>
                    </>
                )}
                </CommandList>
            </Command>
            </PopoverContent>
        </Popover>
        {selectedTags.length >= MAX_SELECTED_TAGS && (
            <p className="text-xs text-muted-foreground">Vous pouvez sélectionner un maximum de {MAX_SELECTED_TAGS} tags.</p>
        )}
    </div>
  );
}
