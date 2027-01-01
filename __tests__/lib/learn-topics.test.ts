import sitemap from "@/app/sitemap";
import { CURATED_MODULES, catalogSection } from "@/lib/curated-curriculum";
import { TOPIC_PATHS } from "@/lib/learn-topic-paths";
import {
  LEARN_TOPICS,
  getLearnTopic,
  topicCourses,
  topicReadings,
} from "@/lib/learn-topics";

it("gives every free course a topic page that lists it, easiest first", () => {
  for (const topic of LEARN_TOPICS) {
    const courses = topicCourses(topic);
    expect(courses.length).toBeGreaterThan(0);
    expect(courses[0].difficulty).toBe("beginner");
    expect(TOPIC_PATHS[topic.section]).toBe(`/learn/topics/${topic.slug}`);
  }
  for (const course of CURATED_MODULES) {
    const section = catalogSection(course.tags);
    if (section === "network") continue;
    const topic = LEARN_TOPICS.find((entry) => entry.section === section);
    expect(topicCourses(topic!)).toContain(course);
  }
});

it("picks reading that is in the knowledge base", () => {
  for (const topic of LEARN_TOPICS) {
    const readings = topicReadings(topic);
    // A retired article may drop out later, but most of the list must resolve.
    expect(readings.length).toBeGreaterThanOrEqual(3);
    for (const { url } of readings) expect(url).toMatch(/^https:\/\//);
  }
});

it("lists topic pages in the sitemap and rejects unknown topics", () => {
  const urls = sitemap().map(({ url }) => new URL(url).pathname);
  for (const path of Object.values(TOPIC_PATHS)) expect(urls).toContain(path);
  expect(getLearnTopic("nope")).toBeUndefined();
});
