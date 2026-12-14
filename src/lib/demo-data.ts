import { Activity, Board, Post } from './types';

export const boards: Board[] = [
  { id: 'general', name: 'General Staff', description: 'Updates, reminders, and conversations for the whole staff community.', category: 'Community', colour: 'mint', owner: 'You', initials: 'GS', subscribers: 42, unread: 3, lastActivity: '18 min ago', subscribed: true },
  { id: 'pd', name: 'Professional Development', description: 'Share learning opportunities, teaching practice, and resources.', category: 'Learning', colour: 'gold', owner: 'Maya Chen', initials: 'PD', subscribers: 28, unread: 5, lastActivity: '1 hr ago', subscribed: true },
  { id: 'tech', name: 'Technology & IT Support', description: 'Helpful fixes, platform updates, and support from the tech team.', category: 'Operations', colour: 'lilac', owner: 'Jon Bell', initials: 'IT', subscribers: 35, unread: 0, lastActivity: 'Yesterday', subscribed: true },
  { id: 'events', name: 'School Events', description: 'Coordinate calendars, celebrations, and community events.', category: 'Community', colour: 'blue', owner: 'Amelia Rose', initials: 'SE', subscribers: 31, unread: 2, lastActivity: 'Yesterday', subscribed: false },
  { id: 'resources', name: 'Staff Resources', description: 'A shared library of templates, guides, and useful documents.', category: 'Resources', colour: 'coral', owner: 'You', initials: 'SR', subscribers: 19, unread: 0, lastActivity: '2 days ago', subscribed: true }
];

export const posts: Post[] = [
  { id: 'p1', boardId: 'general', title: 'A warm welcome to our new staff members', body: 'Please join me in welcoming Priya, Daniel, and Rosa to the Staffroom community. We’re so glad to have you with us this year.', author: 'Elena Torres', initials: 'ET', avatar: 'peach', published: 'Today', time: '9:42 AM', replies: 8, pinned: true, unread: true },
  { id: 'p2', boardId: 'general', title: 'Friday coffee cart is back ☕', body: 'The student leadership team will be running the coffee cart in the library foyer this Friday from 8:00–9:00. Bring your keep cup!', author: 'Marcus Lee', initials: 'ML', avatar: 'teal', published: 'Today', time: '8:17 AM', replies: 4, unread: true },
  { id: 'p3', boardId: 'general', title: 'A small change to the staff meeting agenda', body: 'We’ll spend the first 15 minutes on the new attendance process, followed by our planned year-level check-ins.', author: 'Elena Torres', initials: 'ET', avatar: 'peach', published: 'Yesterday', time: '3:26 PM', replies: 2, unread: false },
  { id: 'p4', boardId: 'pd', title: 'Registration open: restorative practice workshop', body: 'There are eight spots remaining for the October workshop. This session is a practical introduction to restorative conversations in the classroom.', author: 'Maya Chen', initials: 'MC', avatar: 'lavender', published: 'Today', time: '7:54 AM', replies: 12, unread: true },
  { id: 'p5', boardId: 'pd', title: 'What are you reading this term?', body: 'I’m putting together a little staff reading list. Add a reply with a book, podcast, or article that has influenced your practice recently.', author: 'Amelia Rose', initials: 'AR', avatar: 'gold', published: 'Yesterday', time: '1:08 PM', replies: 16, unread: true },
  { id: 'p6', boardId: 'tech', title: 'New projector quick-start guide', body: 'The new classroom projectors are ready to use. I’ve added a two-page guide with the most common setup steps and troubleshooting tips.', author: 'Jon Bell', initials: 'JB', avatar: 'teal', published: 'Yesterday', time: '10:11 AM', replies: 3, unread: false }
];

export const activity: Activity[] = [
  { ...posts[0], boardName: 'General Staff', boardColour: 'mint' },
  { ...posts[3], boardName: 'Professional Development', boardColour: 'gold' },
  { ...posts[1], boardName: 'General Staff', boardColour: 'mint' },
  { ...posts[5], boardName: 'Technology & IT Support', boardColour: 'lilac' }
];
