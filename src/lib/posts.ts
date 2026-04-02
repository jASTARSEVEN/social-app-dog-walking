import { supabase } from './supabase';

export type CreatePostPayload = {
  caption: string;
  image: string;
  petName: string;
};

export type InsertPostResult =
  | { ok: true; id: string }
  | { ok: false; message: string };

export async function insertPostToSupabase(
  payload: CreatePostPayload,
): Promise<InsertPostResult> {
  const {
    data: { session },
  } = await supabase.auth.getSession();

  if (!session?.user) {
    return { ok: false, message: 'You need to be signed in to post.' };
  }

  const { data, error } = await supabase
    .from('posts')
    .insert({
      user_id: session.user.id,
      caption: payload.caption,
      image_url: payload.image,
      pet_name: payload.petName,
    })
    .select('id')
    .single();

  if (error) {
    return {
      ok: false,
      message: error.message ?? 'Could not save your post.',
    };
  }

  return { ok: true, id: data.id as string };
}
