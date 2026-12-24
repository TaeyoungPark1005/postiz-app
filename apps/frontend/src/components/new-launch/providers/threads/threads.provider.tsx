'use client';

import {
  PostComment,
  withProvider,
} from '@gitroom/frontend/components/new-launch/providers/high.order.provider';
import { FC } from 'react';
import { ThreadFinisher } from '@gitroom/frontend/components/new-launch/finisher/thread.finisher';
import { Select } from '@gitroom/react/form/select';
import { Input } from '@gitroom/react/form/input';
import { useSettings } from '@gitroom/frontend/components/launches/helpers/use.values';
import { ThreadsDto } from '@gitroom/nestjs-libraries/dtos/posts/providers-settings/threads.dto';
import { Checkbox } from '@gitroom/react/form/checkbox';
import { useT } from '@gitroom/react/translation/get.transation.service.client';

const replyControl = [
  {
    value: 'everyone',
    label: 'Everyone',
  },
  {
    value: 'accounts_you_follow',
    label: 'Accounts you follow',
  },
  {
    value: 'mentioned_only',
    label: 'Mentioned only',
  },
];

const SettingsComponent: FC = () => {
  const { register } = useSettings();
  const t = useT();

  return (
    <>
      <div className="mb-5">
        <Checkbox
          label={t('label_made_with_ai', 'Made with AI')}
          {...register('made_with_ai')}
        />
      </div>

      <ThreadFinisher />

      <Select
        label="Who can reply"
        {...register('reply_control', {
          value: 'everyone',
        })}
      >
        {replyControl.map((item) => (
          <option key={item.value} value={item.value}>
            {item.label}
          </option>
        ))}
      </Select>

      <Input
        label="Topic tag"
        placeholder={t(
          'threads_topic_tag_placeholder',
          'One topic per post, no # needed (optional)'
        )}
        maxLength={50}
        {...register('topic_tag')}
      />

      <Input
        label="Link attachment"
        placeholder={t(
          'threads_link_attachment_placeholder',
          'Link preview URL - text-only posts (optional)'
        )}
        {...register('link_attachment')}
      />
    </>
  );
};

export default withProvider<ThreadsDto>({
  postComment: PostComment.POST,
  minimumCharacters: [],
  SettingsComponent: SettingsComponent,
  CustomPreviewComponent: undefined,
  dto: ThreadsDto,
  maximumCharacters: 500,
});
