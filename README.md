PROJECT: SCHOOL STAFF COMMUNICATION AND MESSAGE BOARD PLATFORM
Project Overview

Act as a senior full-stack software engineer, software architect, UI/UX designer, database architect, and security specialist.

Help me design and build a modern, polished, fully functional web application for school staff communication.

The application should allow teachers and administrators to communicate through organized message boards, share resources and announcements, subscribe to relevant discussions, manage notifications, and organize information by school year.

The application must be deployable through Netlify, use MongoDB Atlas as its database, and use Resend for transactional email and notification delivery.

This must be a genuine, production-ready application, not simply a visual prototype.

The application should be intuitive enough that teachers can use it daily with minimal training.

Do not simply generate a frontend mockup. Implement persistent database functionality, authentication, authorization, subscriptions, notifications, search, rich-text editing, file uploads, and all other functionality described below.

Before beginning:

Inspect the existing project and its structure.
Identify existing dependencies and functionality.
Establish an appropriate technical architecture.
Explain important architectural decisions.
Create an implementation plan.
Begin building the actual application without stopping after the planning stage.

Make sensible technical decisions independently where necessary.

1. TECHNOLOGY STACK AND ARCHITECTURE

Use the following technologies:

Frontend: React with Next.js or another suitable framework fully compatible with Netlify.
Styling: Tailwind CSS.
Database: MongoDB Atlas.
Email: Resend API.
Hosting and deployment: Netlify.
Authentication: Secure authentication with session management.
Rich-text editor: TipTap, Lexical, or an equivalent capable editor.
File and image uploads: Cloudinary, Cloudflare R2, or another suitable persistent cloud storage solution.

Choose a coherent, maintainable architecture.

Ensure that:

Server-side functionality is compatible with Netlify.
API routes and database operations work in production.
Scheduled email notifications are compatible with Netlify's execution environment.
No functionality relies on local filesystem persistence.
All sensitive credentials are stored using environment variables.
The application can be developed locally and deployed to Netlify.

Provide an .env.example file documenting all required environment variables without exposing actual credentials.

Use reusable components, consistent design patterns, modular code, and clear separation between frontend, backend, database, and external service integrations.

2. AUTHENTICATION AND USER ROLES

The application must have a secure authentication gate.

Only authenticated and authorized school staff should be able to access the message boards.

Implement at least two user roles.

Teacher

Teachers should be able to:

View available message boards.
Subscribe and unsubscribe from message boards.
Subscribe to multiple message boards simultaneously.
Create new message boards.
Edit message boards they own.
Delete message boards they personally created.
Publish new messages and announcements.
Edit their own messages.
Delete their own messages.
Search message boards and posts.
Manage their email notification preferences.
Upload images and attachments.
Create richly formatted messages.
View unread message indicators.
Access archived school-year content.
Bookmark posts.
View their personal activity dashboard.

Teachers must NOT be able to:

Delete messages created by other teachers.
Edit messages created by other teachers.
Delete message boards created by other teachers.
Change another user's account or permissions.
Access administrative functionality.
Pin or unpin announcements unless granted administrator privileges.
Transfer board ownership.
Administrator

Administrators should have full management capabilities, including:

Create, edit, and delete any message board.
Delete or moderate any message.
Manage user accounts.
Change user roles.
Manage school-wide settings.
Manage school-year groupings and tabs.
Archive and restore school years.
Transfer message board ownership.
Pin and unpin important announcements.
Publish school-wide announcements.
Manage notification settings.
Review and moderate inappropriate content.
View administrative audit logs.
Manage board ownership and access.
Configure school-wide notification and digest settings.
Security requirement

All permissions must be enforced server-side.

Hiding buttons or controls in the frontend is not sufficient.

Every protected operation must independently verify the authenticated user's role and ownership permissions before performing the requested action.

Prevent users from bypassing permissions by manipulating API requests, URLs, or frontend state.

3. MESSAGE BOARD FUNCTIONALITY

The core of the application should be a collection of independent message boards.

Each message board should have:

Unique name.
Description explaining its purpose.
Creator/owner.
Creation date.
Last modified date.
Optional category.
School-year grouping.
Subscription system.
Collection of posts and announcements.
Search functionality.
Configurable email notification preferences.
Archived or active status.
Relevant administrative settings.

Potential message board examples:

General Staff Announcements.
School Events.
Professional Development.
Technology and IT Support.
Student Support.
Athletics.
Arts and Music.
Grade-Specific Discussions.
Curriculum and Instruction.
Staff Resources.

These are examples only. Teachers and administrators should be able to create additional boards.

Creating and managing boards

Teachers should be able to create their own message boards.

The creator should automatically become the board owner.

Board owners can:

Edit the board name.
Edit the description.
Manage board settings.
Delete their own boards.
View the board's subscribers.
Manage their own board's organizational details.

Board owners cannot delete or modify boards belonging to other teachers unless they are administrators.

When deleting a board:

Display a confirmation dialog.
Clearly explain that associated content will be affected.
Handle posts, subscriptions, and attachments safely.
Avoid orphaned database records.
Consider soft deletion or an appropriate recovery mechanism.

Administrators should be able to manage all boards regardless of ownership.

4. SUBSCRIPTIONS AND EMAIL NOTIFICATIONS

Teachers must be able to subscribe to multiple message boards simultaneously.

Each teacher should have a personalized subscription dashboard showing:

Boards they currently subscribe to.
Boards they have created.
Available boards they have not subscribed to.
Recently active boards.
Unread message counts.
Notification preferences for each board.
Notification preferences

Email notifications must be optional and configurable independently for each message board.

Provide three notification options:

Immediate notification when a new post is published.
Daily email digest.
No email notifications.

For example:

A teacher could:

Receive immediate emails from General Announcements.
Receive one daily digest from Professional Development.
Subscribe to Technology Support without receiving emails.
Subscribe to several other boards with different preferences.

Unsubscribing from a board must not affect subscriptions to other boards.

Resend integration

Use Resend for all transactional email and notification delivery.

Email notifications should:

Include the message board name.
Include the post title.
Include a readable preview of the post.
Identify the person who published the post.
Include the publication date and time.
Include a direct link to the message.
Use attractive, professionally designed email templates.
Respect individual notification preferences.
Avoid duplicate notifications.

Provide an easy way for teachers to manage notification preferences and unsubscribe from emails.

Implement appropriate safeguards against email loops, excessive notifications, and duplicate delivery.

5. DAILY EMAIL DIGEST SYSTEM

Implement a fully functional daily email digest system.

Teachers who select daily digest notifications should receive one consolidated email summarizing activity across all message boards for which they have selected daily digest notifications.

Digest contents

Each digest should include:

Message board name.
Post title.
Author's name.
Publication date and time.
Short preview of the post.
Direct link to the complete message.
Clear indication of pinned or important announcements.
Grouping of posts by message board.

The digest should resemble a professional school staff newsletter.

Scheduling and delivery
Implement automated scheduled processing compatible with Netlify.
Allow administrators to configure the preferred digest delivery time.
Support the school's timezone.
Ensure each teacher receives only content they are eligible to receive.
Include messages published since the previous successful digest.
Prevent duplicate messages across consecutive digests.
Do not unnecessarily repeat messages already delivered through immediate notifications.
Record delivery status.
Handle delivery failures and retry appropriately.
Use Resend for email delivery.

The digest system must operate automatically after deployment without requiring a developer to manually trigger emails.

Use an appropriate notification queue or delivery-tracking system to ensure reliability.

Make digest processing idempotent so that retrying a scheduled task does not result in duplicate emails.

6. RICH-TEXT MESSAGE EDITOR

This is one of the most important features of the application.

Teachers should have a powerful, intuitive rich-text editor when creating or editing messages.

The editing experience should feel similar to Google Docs or Microsoft Word.

Use TipTap, Lexical, or another suitable editor with extensible formatting capabilities.

Text formatting

Support:

Bold.
Italics.
Underline.
Strikethrough.
Headings and subheadings.
Different font sizes.
Text colours.
Highlight colours.
Bulleted lists.
Numbered lists.
Checklists.
Text alignment.
Indentation.
Block quotes.
Horizontal dividers.
Content insertion

Support:

Uploading and embedding images.
Inserting hyperlinks.
Inserting tables.
Inserting downloadable documents.
Attaching PDFs.
Adding captions to images.
Embedding supported media where appropriate.
Editing experience

Provide:

Intuitive formatting toolbar.
Undo and redo.
Copy and paste formatted content.
Automatic link detection.
Image resizing and alignment.
Table editing with rows and columns.
Responsive editing interface.
Preview before publishing.
Clear indication of draft versus published posts.

Formatting must be preserved when posts are saved, edited, searched, and displayed.

Implement secure HTML sanitization to prevent malicious scripts, unsafe embeds, and other content injection attacks.

File uploads

Use persistent cloud storage.

Do not rely on local application storage.

Implement:

File-type restrictions.
File-size restrictions.
Secure upload handling.
Appropriate file access controls.
Image previews.
Downloadable attachments.
Attachment cleanup when posts are permanently deleted.
7. SCHOOL-YEAR ORGANIZATION AND TABBED NAVIGATION

The complete collection of message boards should be organized into customizable tabs.

A particularly important feature is the ability to group message boards by school year.

Example tabs:

2025–2026.
2026–2027.
2027–2028.

Each tab should contain its own collection of message boards.

Administrator capabilities

Administrators should be able to:

Create new school-year tabs.
Rename tabs.
Reorder tabs.
Archive previous school years.
Restore archived school years.
Move message boards between school years.
Create additional organizational tabs where appropriate.
Configure school-year start and end dates.

Teachers should be able to navigate between tabs and view the message boards within each grouping.

School-year archiving

Previous school years should be archived rather than automatically deleted.

Archiving must preserve:

All message boards.
All posts.
All attachments.
Historical authorship.
Subscription history.
Relevant notification history.
Original publication dates.

Archived school years should remain accessible to authorized teachers.

Requirements:

Clearly distinguish archived school years from active ones.
Archived boards should normally become read-only.
Administrators can restore archived school years.
Administrators can move boards between groupings.
Archived content remains searchable.
Do not automatically delete old content at the end of a school year.
Provide confirmation before archiving or restoring.
Allow administrators to configure whether archived boards can still be subscribed to.

New posts should not be permitted on archived boards unless an administrator explicitly restores the board or overrides its archived status.

8. UNREAD MESSAGE TRACKING

Implement a comprehensive unread message tracking system.

Teachers should immediately identify which message boards have new activity since their last visit.

Requirements
Display unread message counts beside each message board.
Track the last time each individual teacher visited each board.
Identify posts published after that teacher's last visit.
Distinguish between boards with unread messages and boards that have been fully read.
Display an overall unread activity count on the dashboard.
Include unread indicators in school-year tabs.
Include unread indicators in the subscribed boards list.
Allow teachers to mark messages or boards as read.
Automatically update unread indicators when a teacher visits a board.
Ensure unread tracking is individual to each teacher.
Do not mark messages as read merely because they appear in a dashboard preview.

Consider using individual read tracking or per-user, per-board last-visited timestamps to maintain database efficiency.

Reading a board must never change another teacher's unread status.

Administrators should be able to see general activity but must not automatically mark posts as read on behalf of teachers.

9. PINNED ANNOUNCEMENTS AND IMPORTANT MESSAGES

Implement a pinning system for important announcements.

Administrators must be able to pin important messages to the top of relevant message boards.

Requirements
Administrators can pin and unpin messages.
Pinned messages remain prominently displayed above ordinary posts.
Clearly distinguish pinned announcements visually.
Allow administrators to publish school-wide announcements.
Allow announcements to be published across multiple selected boards where appropriate.
Support optional expiration dates for time-sensitive announcements.
Pinned announcements remain visible until unpinned or expired.
Pinning must not change the original author or publication date.
Include pinned announcements in search results.

Teachers must not be able to pin or unpin messages unless they have administrator privileges.

Provide a dedicated school-wide announcements area on the main dashboard.

10. MESSAGE BOARD OWNERSHIP TRANSFER

Implement an administrator-controlled board ownership transfer system.

This is important because teachers may leave the school, change roles, or no longer be responsible for maintaining a message board.

Requirements
Administrators can transfer ownership of any message board to another active teacher.
Provide a searchable list of eligible teachers.
Require confirmation before completing a transfer.
Automatically update the board's ownership information in MongoDB.
Preserve original creator attribution.
Preserve historical messages, subscribers, and attachments.
Notify the new owner that they have been assigned responsibility for the board.
Optionally notify the previous owner.
Record ownership changes in an administrative audit log.

After a transfer:

The new owner receives normal board-owner permissions.
The new owner can edit board details.
The new owner can delete the board.
The previous owner loses ownership privileges unless they are independently an administrator.
Administrators retain full control regardless of ownership.
11. SEARCH FUNCTIONALITY

Implement a comprehensive search system across the entire application.

Global search

Users should be able to search:

Message board names.
Message board descriptions.
Post titles.
Post contents.
Authors.
Relevant attachments.
Document names.
Individual board search

Each message board must also have its own search function to locate content within that specific board.

Search experience

Include:

Search bar with autocomplete or suggestions.
Relevant search results.
Highlighted search terms.
Filters by message board.
Filters by school year.
Filters by author.
Filters by date.
Sorting by newest.
Sorting by oldest.
Sorting by relevance.

Search results should respect the current user's access permissions.

Archived school years and historical posts must remain searchable.

Include pinned announcements in search results.

Use appropriate MongoDB indexing or Atlas Search to maintain performance as the application grows.

12. DASHBOARD AND USER EXPERIENCE

Create a clean, modern, intuitive dashboard.

The application should feel like a professional internal school communication platform rather than a generic forum.

Main dashboard

Include:

Welcome message.
Recent activity.
Recently published posts.
My subscribed message boards.
Boards I created.
Available message boards.
School-year navigation tabs.
Global search.
Overall unread message count.
Individual unread indicators.
Pinned school-wide announcements.
Notification preference shortcuts.
Quick links to active discussions.
Recently visited boards.
Access to archived school years.
Personal activity information.

The dashboard should prioritize unread messages and important pinned announcements.

Teachers should be able to identify what requires their attention immediately after logging in.

Message board interface

Each board should display:

Board name.
Board description.
Subscribe/unsubscribe control.
Notification preference control.
Search bar.
Recent messages.
Post author.
Publication date and time.
Post content and attachments.
Pinned announcements.
Unread indicators.
Controls for editing or deleting the user's own posts.
Appropriate owner and administrator controls.

If commenting or threaded discussions are implemented, ensure that permissions are consistent with the rest of the platform.

Design requirements

Use a visually polished design with:

Modern typography.
Consistent spacing.
Subtle shadows and borders.
Clear visual hierarchy.
Attractive cards and navigation.
Intuitive icons.
Accessible colour contrast.
Responsive layouts.
Consistent interaction patterns.

Prioritize desktop usability while ensuring full functionality on:

Desktop computers.
Laptops.
Tablets.
Mobile phones.

Avoid an overly complicated interface.

The platform should be easy for teachers with varying levels of technical experience.

13. ADDITIONAL QUALITY-OF-LIFE FEATURES

Implement the following features where appropriate:

Pin important announcements.
Mark messages as important.
Allow teachers to bookmark posts.
Display unread message indicators.
Track the last time a user visited each board.
Add comments and threaded discussions.
Allow administrators to lock message boards.
Support draft posts.
Allow previewing messages before publishing.
Display user profiles and profile pictures.
Provide an in-app notification centre.
Add pagination or infinite scrolling.
Provide confirmation dialogs for destructive actions.
Display helpful empty states.
Include loading indicators.
Display meaningful error messages.
Allow administrators to manage inactive user accounts.
Provide board ownership transfer.
Provide historical school-year archiving.

Prioritize core functionality before implementing secondary enhancements.

14. DATABASE DESIGN

Use MongoDB Atlas.

Design a normalized, maintainable data model appropriate for the application.

At minimum, consider the following collections.

Users

Include:

User ID.
Name.
Email.
Password hash or authentication provider reference.
Role.
Account status.
Profile picture.
Last login.
Timezone.
Notification preferences.
Creation timestamp.
MessageBoards

Include:

Board ID.
Name.
Description.
Original creator ID.
Current owner ID.
School-year grouping ID.
Category.
Archived status.
Archived date.
Creation timestamp.
Last modified timestamp.
Posts

Include:

Post ID.
Board ID.
Author ID.
Title.
Rich-text content.
Searchable text representation.
Pinned status.
Pin expiration date.
Publication timestamp.
Last edited timestamp.
Attachment references.
Draft or published status.
Subscriptions

Include:

Subscription ID.
User ID.
Message board ID.
Subscription date.
Notification frequency.
Last visited timestamp.
Last read timestamp.
Relevant notification preferences.
Notifications

Include:

Notification ID.
Recipient ID.
Associated message ID.
Associated board ID.
Notification type.
Delivery method.
Delivery status.
Creation timestamp.
Delivery timestamp.
SchoolYears

Include:

School-year ID.
Name.
Start date.
End date.
Active or archived status.
Archive timestamp.
Ordering information.
Attachments

Include:

Attachment ID.
Associated post ID.
File name.
File type.
File size.
Cloud storage reference.
Uploading user.
Creation timestamp.
AuditLogs

Include:

Administrator ID.
Action performed.
Affected user or resource.
Previous value where appropriate.
New value where appropriate.
Timestamp.
Relevant metadata.

Track important actions, including:

Board ownership transfers.
Board deletions.
School-year archiving.
School-year restoration.
Administrative message moderation.
Changes to permissions.
User account management.
Additional database considerations

Implement:

Appropriate MongoDB indexes.
Validation.
Timestamps.
Unique constraints where appropriate.
Efficient relationships.
Safe deletion strategies.
Appropriate cleanup of related records.
Protection against duplicate subscriptions.
Efficient unread tracking.
Reliable notification delivery tracking.

Ensure database operations remain efficient as the number of teachers, boards, and messages increases.

15. SECURITY AND PRIVACY

Security is essential because this is an internal school communication platform.

Implement:

Secure authentication.
Server-side role and ownership checks.
Protected API endpoints.
Secure session handling.
Password hashing if password authentication is used.
Input validation.
HTML sanitization.
File upload validation.
Rate limiting where appropriate.
Protection against common web vulnerabilities.
Secure environment variable handling.
Appropriate access controls for uploaded files.
Secure database connection management.
Protection against unauthorized data access.

Do not expose MongoDB credentials, Resend API keys, or other secrets in frontend code.

Consider restricting registration to approved school email domains or administrator-invited accounts.

Ensure users can only access information they are authorized to view.

Pay particular attention to student privacy. The application should be designed for staff communication and should not unnecessarily expose sensitive student information.

16. NETLIFY DEPLOYMENT

The application must be designed for successful deployment to Netlify.

Provide:

Correct project configuration.
Appropriate build commands.
Netlify configuration files where required.
Compatible server-side functionality.
Environment variable documentation.
MongoDB Atlas setup instructions.
Resend domain verification instructions.
Resend API configuration instructions.
File storage configuration instructions.
Scheduled task configuration.
Production deployment instructions.

Do not rely on local filesystem persistence.

Ensure all application data, uploads, and notifications continue working after deployment.

Test the production build before considering the application complete.

Document any external services that require additional configuration.

17. TESTING REQUIREMENTS

Build automated tests for critical functionality.

Test the following scenarios.

Authentication and permissions
Teachers can authenticate.
Administrators can authenticate.
Unauthorized users cannot access protected content.
Teachers cannot delete other teachers' messages.
Teachers cannot delete other teachers' boards.
Administrators can manage all boards and messages.
Permissions are enforced server-side.
Message boards
Teachers can create boards.
Teachers can edit their own boards.
Teachers can delete their own boards.
Teachers cannot modify another teacher's boards.
Administrators can manage all boards.
Subscriptions
Teachers can subscribe to multiple boards.
Teachers can unsubscribe independently.
Notification preferences are saved per board.
Duplicate subscriptions are prevented.
Email notifications
Immediate notifications work.
Daily digests work.
No-notification preferences are respected.
Emails contain correct message information.
Duplicate notifications are prevented.
Delivery failures are handled appropriately.
Rich-text editor
Formatting persists after saving and reloading.
Images remain available after deployment.
Links work correctly.
Tables display correctly.
Attachments can be downloaded.
Unsafe content is sanitized.
Unread tracking
New posts trigger unread indicators.
Visiting a board updates the individual teacher's read status.
Reading a board does not affect another teacher's status.
Dashboard unread counts update correctly.
Pinned announcements
Administrators can pin and unpin posts.
Pinned posts appear above ordinary posts.
Teachers cannot pin or unpin posts.
Expired announcements behave correctly.
Ownership transfer
Administrators can transfer ownership.
New owners receive the correct permissions.
Previous owners lose ownership privileges.
Original creator attribution remains intact.
Historical posts and attachments remain available.
School-year archiving
Archived school years remain searchable.
Historical content remains accessible.
Archived boards cannot receive new posts by default.
Administrators can restore archived content.
Archiving does not delete posts or attachments.
Daily email digests
Teachers receive digests according to individual preferences.
Multiple boards are consolidated into one email.
Immediate notifications remain separate.
Duplicate messages are prevented.
Delivery failures are handled appropriately.
Digest scheduling respects the configured timezone.
Search
Global search returns relevant results.
Individual board search works.
Archived content remains searchable.
Search results respect user permissions.
Filters work correctly.
18. DEVELOPMENT APPROACH

Build the application in logical stages.

Suggested development sequence:

Inspect the project and establish the architecture.
Create the design system and application layout.
Implement authentication and user roles.
Implement MongoDB connectivity and database models.
Build message board creation and management.
Implement subscriptions and permissions.
Build the rich-text editor.
Implement image and document uploads.
Implement Resend notifications.
Implement daily email digests and scheduling.
Implement unread message tracking.
Implement pinned announcements.
Implement board ownership transfers.
Build school-year tabs and archiving.
Implement global and board-specific search.
Build the teacher dashboard.
Build administrator functionality.
Implement additional quality-of-life features.
Test security and functionality.
Test Netlify deployment compatibility.

Do not sacrifice functionality to rush through the development stages.

Maintain a clear record of completed features and outstanding work.

19. DEVELOPMENT PRINCIPLES

Follow these principles throughout development:

Build a genuinely functional application, not just a frontend mockup.
Make sensible technical decisions independently.
Explain important architectural choices.
Do not leave placeholder buttons or non-functional features.
Do not use mock data as a substitute for real database functionality.
Keep the code modular, maintainable, and well documented.
Use reusable components.
Prioritize security and data integrity.
Test features before considering them complete.
Never hardcode secrets or credentials.
Handle errors gracefully.
Ensure responsive functionality.
Avoid unnecessary dependencies.
Optimize for maintainability and future development.
Do not silently substitute mock functionality for external services that have not been configured.

If an external service requires API keys or additional configuration, implement the integration properly and provide clear setup instructions.

If a feature cannot be completed because an external credential is unavailable, explain precisely what remains to be configured.

Do not claim a feature is complete until it has been implemented and tested.

20. FINAL OBJECTIVE

Deliver a complete, polished, production-ready school staff communication platform.

The application should allow teachers and administrators to:

Communicate through customizable message boards.
Organize boards by school year.
Subscribe to multiple boards.
Control individual email notification preferences.
Receive immediate notifications or consolidated daily email digests.
Create richly formatted messages.
Upload and share images and documents.
Search the entire platform.
Track unread messages.
Identify important pinned announcements.
Transfer board ownership when necessary.
Archive and access historical school-year content.
Manage their own boards and messages according to their permissions.

Administrators should have comprehensive control over the platform, users, boards, announcements, ownership, and school-year organization.

The result should feel like a professional internal school communication system that teachers can use as part of their everyday workflow.

START BUILDING

Begin by inspecting the existing project.

Then:

Present the proposed architecture and explain the major technology choices.
Identify the external accounts, API keys, and configuration required.
Establish the project structure.
Build the application systematically.
Test each major feature as it is implemented.
Prepare the application for Netlify deployment.

Do not stop after presenting an implementation plan. Proceed with building the actual application.

The ultimate goal is a working application that can be deployed, configured, and used by a real school staff community.