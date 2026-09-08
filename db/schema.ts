import { sqliteTable, text, integer, uniqueIndex } from 'drizzle-orm/sqlite-core';
export const members=sqliteTable('members',{
 id:text('id').primaryKey(),email:text('email').notNull(),name:text('name').notNull(),role:text('role',{enum:['student','teacher']}).notNull(),authUserId:text('auth_user_id'),enabled:integer('enabled').notNull().default(1),demo:integer('demo').notNull().default(0),createdAt:text('created_at').notNull()
},t=>[uniqueIndex('members_email_unique').on(t.email),uniqueIndex('members_auth_user_unique').on(t.authUserId)]);
export const workspaces=sqliteTable('workspaces',{memberId:text('member_id').primaryKey().references(()=>members.id),data:text('data').notNull(),revision:integer('revision').notNull().default(0),updatedAt:text('updated_at').notNull()});
export const reviews=sqliteTable('reviews',{publishedData:text('published_data').notNull().default('{}'),studentId:text('student_id').primaryKey().references(()=>members.id),teacherId:text('teacher_id').notNull().references(()=>members.id),data:text('data').notNull(),revision:integer('revision').notNull().default(0),updatedAt:text('updated_at').notNull()});
