import { MESSAGE_MAX_LENGTH, type PostMessageBody } from '@app/shared';
import { z } from 'zod';

export const PostMessageSchema = z.object({
  content: z.string().trim().min(1).max(MESSAGE_MAX_LENGTH),
}) satisfies z.ZodType<PostMessageBody>;

export type PostMessageDto = z.infer<typeof PostMessageSchema>;
