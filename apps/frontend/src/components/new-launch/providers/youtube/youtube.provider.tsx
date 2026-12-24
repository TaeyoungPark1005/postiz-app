'use client';

import { FC, useMemo } from 'react';
import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { YoutubeSettingsDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/youtube.settings.dto';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { Input } from '@gitroom/react/form/input';
import { MediumTags } from '@gitroom/frontend/components/new-launch/providers/medium/medium.tags';
import { useWatch } from 'react-hook-form';
import { useT } from '@gitroom/react/translation/get.transation.service.client';
import { Select } from '@gitroom/react/form/select';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { YoutubePreview } from '@gitroom/frontend/components/new-launch/providers/youtube/youtube.preview';
import { YoutubeCaptionFields } from '@gitroom/frontend/components/new-launch/providers/youtube/youtube.caption.fields';
import { useIntegration } from '@gitroom/frontend/components/launches/helpers/use.integration';
import { stripHtmlValidation } from '@gitroom/helpers/utils/strip.html.validation';
const type = [
  {
    label: 'Public',
    value: 'public',
  },
  {
    label: 'Private',
    value: 'private',
  },
  {
    label: 'Unlisted',
    value: 'unlisted',
  },
];

const madeForKids = [
  {
    label: 'No',
    value: 'no',
  },
  {
    label: 'Yes',
    value: 'yes',
  },
];

// YouTube Data API 의 videoCategory ID. 업로드에 사용 가능한 것만 추렸다.
// 지역마다 사용 가능 목록이 달라 값이 없으면 아예 보내지 않는다.
const categories = [
  { label: 'Film & Animation', value: '1' },
  { label: 'Autos & Vehicles', value: '2' },
  { label: 'Music', value: '10' },
  { label: 'Pets & Animals', value: '15' },
  { label: 'Sports', value: '17' },
  { label: 'Travel & Events', value: '19' },
  { label: 'Gaming', value: '20' },
  { label: 'People & Blogs', value: '22' },
  { label: 'Comedy', value: '23' },
  { label: 'Entertainment', value: '24' },
  { label: 'News & Politics', value: '25' },
  { label: 'Howto & Style', value: '26' },
  { label: 'Education', value: '27' },
  { label: 'Science & Technology', value: '28' },
  { label: 'Nonprofits & Activism', value: '29' },
];

const languages = [
  { label: 'Korean', value: 'ko' },
  { label: 'English', value: 'en' },
  { label: 'Japanese', value: 'ja' },
  { label: 'Chinese (Simplified)', value: 'zh-Hans' },
  { label: 'Spanish', value: 'es' },
  { label: 'French', value: 'fr' },
  { label: 'German', value: 'de' },
  { label: 'Portuguese', value: 'pt' },
];
const YoutubeSettings: FC = () => {
  const t = useT();
  const { register, control, setValue } = useSettings();
  const { value } = useIntegration();
  // the thumbnail is set from the media settings now, older posts may still
  // carry one here, and it wins over the media thumbnail
  const thumbnail = useWatch({ control, name: 'thumbnail' });
  // the post text is the video description (snippet.description), cleaned
  // the same way as when it is posted
  const description = useMemo(() => {
    const content = value?.[0]?.content || '';
    return stripHtmlValidation(
      'normal',
      content,
      true,
      false,
      !/<\/?[a-z][\s\S]*>/i.test(content)
    ).trim();
  }, [value]);
  return (
    <div className="flex flex-col">
      <Input label="Title" {...register('title')} maxLength={100} />
      <div className="flex flex-col gap-[6px] mb-[18px]">
        <div className="text-[14px]">
          {t('label_description', 'Description')}
        </div>
        {!!description && (
          <div
            dir="auto"
            className="bg-newBgColorInner border-newTableBorder border rounded-[8px] px-[16px] py-[10px] text-[14px] text-textColor whitespace-pre-line break-words line-clamp-3"
          >
            {description}
          </div>
        )}
        <div className="text-[12px] opacity-70">
          {t(
            'youtube_description_is_post_text',
            'Your post text is the video description. Edit it in the editor.'
          )}
        </div>
      </div>
      <Select
        label="Privacy Status"
        {...register('type', {
          value: 'public',
        })}
      >
        {type.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <Select
        label="Made for kids"
        {...register('selfDeclaredMadeForKids', {
          value: 'no',
        })}
      >
        {madeForKids.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <Select label="Category" {...register('categoryId')}>
        <option value="">Default</option>
        {categories.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <Select label="Language" {...register('defaultLanguage')}>
        <option value="">Default</option>
        {languages.map((t) => (
          <option key={t.value} value={t.value}>
            {t.label}
          </option>
        ))}
      </Select>
      <Input
        label="Playlist ID"
        placeholder="Add the video to this playlist after upload (optional)"
        {...register('playlistId')}
      />
      <MediumTags label="Tags" {...register('tags')} />
      <div className="mt-[18px]">
        <Checkbox
          label={t(
            'youtube_made_with_ai',
            'Made with AI (realistic altered or synthetic content)'
          )}
          {...register('made_with_ai')}
        />
      </div>
      <YoutubeCaptionFields />
      {!!thumbnail?.path && (
        <div className="mt-[20px] flex items-center gap-[10px] text-[12px]">
          <div className="flex-1">
            {t(
              'youtube_thumbnail_overrides_media',
              'This post has a YouTube-specific thumbnail, which overrides the thumbnail set in the media settings.'
            )}
          </div>
          <div
            onClick={() =>
              setValue('thumbnail', undefined, { shouldDirty: true })
            }
            className="cursor-pointer text-[#FF3F3F] font-[600]"
          >
            {t('remove', 'Remove')}
          </div>
        </div>
      )}
    </div>
  );
};
export default withProvider({
  postComment: PostComment.COMMENT,
  comments: false,
  minimumCharacters: [],
  SettingsComponent: YoutubeSettings,
  CustomPreviewComponent: YoutubePreview,
  dto: YoutubeSettingsDto,
  maximumCharacters: 5000,
});
