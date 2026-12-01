import { describe, expect, it } from 'vitest';
import { youtubeId } from './youtube';

describe('youtubeId', () => {
  it('reads the id from every link shape the admin pastes', () => {
    expect(youtubeId('https://youtu.be/X1aFkAkFASk?si=ZVr3GUht3X2r8PBh')).toBe('X1aFkAkFASk');
    expect(youtubeId('https://www.youtube.com/watch?v=U6sbm1OaJb8&t=10')).toBe('U6sbm1OaJb8');
    expect(youtubeId('https://m.youtube.com/watch?v=U6sbm1OaJb8')).toBe('U6sbm1OaJb8');
    expect(youtubeId('https://www.youtube.com/embed/kw0YhiqOPFg')).toBe('kw0YhiqOPFg');
    expect(youtubeId('https://youtube.com/shorts/kw0YhiqOPFg')).toBe('kw0YhiqOPFg');
  });

  it('says nothing for other sites and odd ids', () => {
    expect(youtubeId('https://vimeo.com/123456789')).toBeNull();
    expect(youtubeId('https://youtu.be/<script>')).toBeNull();
    expect(youtubeId('https://www.youtube.com/watch?v=a"b')).toBeNull();
    expect(youtubeId('not a url')).toBeNull();
  });
});
