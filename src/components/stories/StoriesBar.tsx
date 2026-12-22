import { Plus } from 'lucide-react';
import type { Story, UserProfile } from '../../types';
import { Avatar } from '../ui/Avatar';

export interface StoryGroup {
  authorId: string;
  authorUsername: string;
  authorName: string;
  authorPhotoURL?: string;
  authorIsVerified?: boolean;
  stories: Story[];
  hasUnseen: boolean;
}

interface StoriesBarProps {
  currentUser: UserProfile;
  groups: StoryGroup[];
  onOpenGroup: (groupIndex: number) => void;
  onAddStory: () => void;
}

export function StoriesBar({ currentUser, groups, onOpenGroup, onAddStory }: StoriesBarProps) {
  const myGroupIndex = groups.findIndex((g) => g.authorId === currentUser.uid);
  const hasMyStory = myGroupIndex >= 0;

  return (
    <div className="border-b border-slate-200/80 dark:border-slate-800/80 py-3.5 md:rounded-xl md:border md:mb-5 bg-white dark:bg-[#0B0D11] md:dark:bg-[#101319]">
      <div className="flex items-start gap-4 overflow-x-auto no-scrollbar px-4">
        {/* Your Story / Add Story */}
        <div className="flex flex-col items-center gap-1.5 shrink-0 w-[68px]">
          <div className="relative">
            <button
              type="button"
              onClick={() => (hasMyStory ? onOpenGroup(myGroupIndex) : onAddStory())}
              aria-label={hasMyStory ? 'View your story' : 'Add to your story'}
              className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1877F2] rounded-full"
            >
              <Avatar
                src={currentUser.photoURL}
                name={currentUser.displayName}
                size="lg"
                ring={hasMyStory ? (groups[myGroupIndex].hasUnseen ? 'unseen' : 'seen') : 'none'}
              />
            </button>
            <button
              type="button"
              onClick={onAddStory}
              aria-label="Create new story"
              className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-[#1877F2] border-2 border-white dark:border-[#0B0D11] text-white flex items-center justify-center hover:bg-[#1464D0] transition-colors"
            >
              <Plus className="w-3.5 h-3.5 stroke-[2.8]" />
            </button>
          </div>
          <span className="text-[11px] font-medium text-slate-700 dark:text-slate-300 truncate w-full text-center">
            Your story
          </span>
        </div>

        {/* Other Users' Stories */}
        {groups.map((group, idx) => {
          if (group.authorId === currentUser.uid) return null;
          return (
            <button
              key={group.authorId}
              type="button"
              onClick={() => onOpenGroup(idx)}
              className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group focus-visible:outline-none"
            >
              <span className="transition-transform duration-150 group-hover:scale-105">
                <Avatar
                  src={group.authorPhotoURL}
                  name={group.authorName}
                  size="lg"
                  ring={group.hasUnseen ? 'unseen' : 'seen'}
                />
              </span>
              <span
                className={`text-[11px] truncate w-full text-center ${
                  group.hasUnseen
                    ? 'font-semibold text-slate-900 dark:text-white'
                    : 'font-normal text-slate-500 dark:text-slate-400'
                }`}
              >
                {group.authorUsername}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
