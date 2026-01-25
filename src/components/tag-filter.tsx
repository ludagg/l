'use client';

import * as React from 'react';
import { ChevronsUpDown, X, Check } from 'lucide-react';
import { useCollection, useFirestore, useMemoFirebase } from '@/firebase';
import { collection } from 'firebase/firestore';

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
import { Skeleton } from './ui/skeleton';
import type { Tag } from '@/lib/types';

interface TagFilterProps {
  selectedTags: string[];
  onChange: (tags: string[]) => void;
}

const MAX_SELECTED_TAGS = 10;

export default function TagFilter({ selectedTags, onChange }: TagFilterProps) {
  const [open, setOpen] = React.useState(false);
  const firestore = useFirestore();

  const tagsQuery = useMemoFirebase(() => {
    if (!firestore) return null;
    return collection(firestore, 'tags');
  }, [firestore]);

  const { data: allTags, isLoading } = useCollection<Tag>(tagsQuery);

  const handleSelect = (tagName: string) => {
    if (selectedTags.length < MAX_SELECTED_TAGS) {
      onChange([...selectedTags, tagName]);
    }
  };

  const handleUnselect = (tagName: string) => {
    onChange(selectedTags.filter((t) => t !== tagName));
  };

  const sortedTags = React.useMemo(() => {
    return allTags
      ?.map(tag => tag)
      .sort((a, b) => b.epreuveCount - a.epreuveCount) || [];
  }, [allTags]);


  if (isLoading) {
    return <Skeleton className="h-11 w-full" />;
  }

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
                        const isSelected = selectedTags.includes(tag.name);
                        return (
                            <CommandItem
                                key={tag.id}
                                value={tag.name}
                                onSelect={() => {
                                    if (isSelected) {
                                    handleUnselect(tag.name);
                                    } else {
                                    handleSelect(tag.name);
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
                                <span>{tag.name}</span>
                                <span className="ml-auto text-xs text-muted-foreground">{tag.epreuveCount}</span>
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
