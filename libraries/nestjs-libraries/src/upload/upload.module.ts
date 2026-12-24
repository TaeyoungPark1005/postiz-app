import { Global, Module } from '@nestjs/common';
import { UploadFactory } from './upload.factory';
import {
  CAPTION_STORAGE,
  CaptionUploadService,
} from '@gitroom/nestjs-libraries/upload/captions/caption-upload.service';

@Global()
@Module({
  providers: [
    UploadFactory,
    {
      provide: CAPTION_STORAGE,
      useFactory: () => UploadFactory.createStorage(),
    },
    CaptionUploadService,
  ],
  exports: [UploadFactory, CaptionUploadService],
})
export class UploadModule {}
