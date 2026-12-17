import type { AppState, Question, SourceDoc, Subject, VideoItem } from '../types';
import { DEFAULT_GEMINI_MODEL, GEMINI_MODELS } from '../lib/ai';
import { WEBLLM_MODELS } from '../lib/localAi';
import { SUPABASE_READY } from '../lib/supabase';
import { wordCount } from '../lib/text';
import { randomizeChoices } from '../lib/utils';

const CREATED = '2026-01-05T08:00:00.000Z';

function subject(
  id: string,
  name: string,
  icon: string,
  color: string,
  description: string
): Subject {
  return { id, name, icon, color, description, active: true, createdAt: CREATED, starter: true };
}

function source(
  id: string,
  subjectId: string,
  title: string,
  author: string,
  text: string
): SourceDoc {
  return {
    id,
    subjectId,
    title,
    author,
    kind: 'notes',
    text,
    wordCount: wordCount(text),
    createdAt: CREATED,
    generatedCount: 0,
    starter: true,
  };
}

function place(correct: string, wrongs: string[], position: number): { choices: string[]; answer: number } {
  const choices = [...wrongs];
  choices.splice(position, 0, correct);
  return { choices, answer: position };
}

function question(
  id: string,
  subjectId: string,
  sourceId: string,
  stem: string,
  correct: string,
  wrongs: string[],
  position: number,
  explanation: string,
  excerpt: string,
  tags: string[],
  difficulty: Question['difficulty'] = 'medium',
  author?: string
): Question {
  const placed = place(correct, wrongs, position);
  const { choices, answer } = randomizeChoices(placed.choices, placed.answer);
  return {
    id,
    subjectId,
    sourceId,
    type: 'seed',
    stem,
    choices,
    answer,
    explanation,
    excerpt,
    difficulty,
    tags,
    author,
    createdAt: CREATED,
    origin: 'seed',
  };
}


function applicationQuestion(
  id: string,
  subjectId: string,
  sourceId: string,
  stem: string,
  correct: string,
  wrongs: string[],
  position: number,
  explanation: string,
  excerpt: string,
  tags: string[],
  difficulty: Question['difficulty'] = 'medium',
  author?: string
): Question {
  const item = question(id, subjectId, sourceId, stem, correct, wrongs, position, explanation, excerpt, tags, difficulty, author);
  return { ...item, type: 'application', tags: [...tags, 'application'] };
}

const PERSONALITY_TEXT = `Personality Theory Essentials

Sigmund Freud developed psychoanalytic theory and proposed that personality consists of the id, the ego, and the superego. The id operates on the pleasure principle and demands immediate gratification. The ego operates on the reality principle and mediates between the id and the superego. The superego represents internalized moral standards and ideals learned from parents and society.

Freud described five psychosexual stages: oral, anal, phallic, latency, and genital. Fixation at a stage may shape adult personality traits.

Carl Jung founded analytical psychology and introduced the collective unconscious, a shared reservoir of ancestral memories. Jung called the universal patterns within the collective unconscious archetypes, such as the persona, the shadow, the anima, the animus, and the self. Jung also popularized the terms introversion and extraversion.

Alfred Adler established individual psychology. Adler believed that feelings of inferiority motivate people to strive for superiority and perfection. He emphasized social interest, the innate potential to cooperate with others for the common good.

Karen Horney developed psychoanalytic social theory. Horney argued that basic anxiety arises when a child feels isolated and helpless in a potentially hostile world. She described three neurotic trends: moving toward people, moving against people, and moving away from people.

Erik Erikson proposed eight stages of psychosocial development across the lifespan. The first stage, trust versus mistrust, occurs in infancy. The fifth stage, identity versus role confusion, occurs during adolescence.

B. F. Skinner championed radical behaviorism and operant conditioning. Skinner argued that behavior is shaped by consequences such as reinforcement and punishment.

Albert Bandura developed social cognitive theory. Bandura introduced the concept of self-efficacy, a person's belief in their capacity to execute behaviors necessary to produce specific outcomes.

Carl Rogers founded person-centered therapy. Rogers emphasized unconditional positive regard, the genuine acceptance of a client regardless of behavior. He believed in the actualizing tendency, the innate drive to maintain and enhance the self.

Abraham Maslow created a hierarchy of needs with self-actualization at the top. Gordon Allport distinguished cardinal, central, and secondary dispositions. Raymond Cattell used factor analysis to identify sixteen source traits, published as the 16PF. Hans Eysenck proposed the PEN model of psychoticism, extraversion, and neuroticism.`;

const ASSESSMENT_TEXT = `Psychological Assessment Essentials

Psychological assessment is the process of gathering and integrating data about a person using tests, interviews, observations, and collateral information. A psychological test is an objective and standardized measure of a sample of behavior.

Reliability refers to the consistency of scores across occasions, raters, or items. Test-retest reliability examines stability over time. Internal consistency measures the degree to which items on a test correlate with one another, often estimated with Cronbach's alpha. Inter-rater reliability measures agreement between two or more scorers.

Validity refers to the degree to which a test measures what it is intended to measure. Content validity examines whether test items represent the domain being measured. Criterion validity compares test scores with an external outcome; concurrent validity uses a criterion measured at the same time, while predictive validity forecasts a future outcome. Construct validity examines whether a test measures the intended psychological construct, supported by convergent and discriminant evidence.

Standardization requires uniform administration, scoring, and interpretation procedures. Norms are the performance standards of a reference group, and a percentile rank indicates the percentage of examinees scoring at or below a given score.

The Wechsler Adult Intelligence Scale (WAIS) reports index scores as well as a full scale score. The Stanford-Binet Intelligence Scales historically computed intelligence quotient as mental age divided by chronological age multiplied by 100. The Minnesota Multiphasic Personality Inventory (MMPI) is a widely used self-report personality inventory with clinical and validity scales. The Rorschach Inkblot Test and the Thematic Apperception Test (TAT) are projective measures.

The four scales of measurement are nominal, ordinal, interval, and ratio. Nominal scales label categories, ordinal scales rank order, interval scales have equal units but no true zero, and ratio scales have a true zero point.

Item analysis examines item difficulty, the proportion of examinees answering an item correctly, and item discrimination, the ability of an item to distinguish high and low scorers.`;

const ABNORMAL_TEXT = `Abnormal Psychology Essentials

Abnormal behavior is behavior that is deviant, distressing, dysfunctional, or dangerous. The DSM-5-TR is the diagnostic manual published by the American Psychiatric Association.

Generalized anxiety disorder is characterized by excessive, persistent worry about multiple areas of life for at least six months. Panic disorder involves recurrent unexpected panic attacks and fear of future attacks. Agoraphobia is anxiety about situations where escape may be difficult. Social anxiety disorder is intense fear of social scrutiny. A specific phobia is marked fear of a particular object or situation.

Obsessive-compulsive disorder involves obsessions, which are intrusive and unwanted thoughts, and compulsions, which are repetitive behaviors performed to reduce distress. Posttraumatic stress disorder may develop after exposure to a traumatic event and includes intrusion, avoidance, negative cognition and mood, and hyperarousal.

Major depressive disorder requires depressed mood or loss of interest for at least two weeks, plus additional symptoms such as sleep or appetite change, fatigue, and difficulty concentrating. Persistent depressive disorder is a chronic depressed mood lasting at least two years. Bipolar I disorder involves at least one manic episode, while bipolar II disorder involves hypomanic and major depressive episodes.

Schizophrenia is a psychotic disorder with positive symptoms, negative symptoms, and disorganized symptoms. Positive symptoms include delusions and hallucinations. Negative symptoms include flat affect, alogia, and avolition. Disorganized symptoms include disorganized speech and grossly disorganized behavior.

Personality disorders are grouped into three clusters. Cluster A includes paranoid, schizoid, and schizotypal personality disorders and is described as odd or eccentric. Cluster B includes antisocial, borderline, histrionic, and narcissistic personality disorders and is described as dramatic or erratic. Cluster C includes avoidant, dependent, and obsessive-compulsive personality disorders and is described as anxious or fearful.

Anorexia nervosa involves restriction of energy intake leading to significantly low body weight and an intense fear of gaining weight. Bulimia nervosa involves binge eating followed by inappropriate compensatory behaviors. Attention-deficit/hyperactivity disorder is a neurodevelopmental disorder marked by inattention and hyperactivity-impulsivity.`;

const HRM_TEXT = `Human Resource Management Essentials

Human resource management is the process of acquiring, training, appraising, and compensating employees while attending to labor relations, health and safety, and fairness concerns. The core HR functions include workforce planning, recruitment, selection, training and development, performance management, compensation and benefits, and employee relations.

Job analysis is the systematic process of collecting information about the duties, responsibilities, and requirements of a job. Job analysis produces two key documents: the job description, which lists duties and responsibilities, and the job specification, which lists the knowledge, skills, and abilities required.

Recruitment is the process of attracting qualified candidates. Internal sources include promotions and employee referrals; external sources include job boards, campus recruitment, and employment agencies. Selection is the process of choosing the best candidate using tools such as structured interviews, work samples, and assessment centers.

Training needs analysis identifies gaps at three levels: organizational analysis, task analysis, and person analysis. Onboarding is the process of integrating a new employee into the organization.

Performance appraisal is the systematic evaluation of employee performance. Common methods include graphic rating scales, behaviorally anchored rating scales (BARS), critical incident techniques, management by objectives (MBO), and 360-degree feedback.

Compensation includes direct pay such as base salary and incentives, and indirect pay such as benefits. Job evaluation determines the relative worth of jobs using methods such as ranking, classification, and the point-factor method. A compa-ratio compares an employee's pay to the midpoint of the pay range.

Human resource metrics include turnover rate, absenteeism rate, time to fill, cost per hire, and training return on investment. Employee engagement is the emotional commitment an employee has to the organization and its goals. Human resource information systems support record keeping, payroll, and analytics.`;

const LABOR_TEXT = `Philippine Labor and Employment Law Essentials

The Labor Code of the Philippines, Presidential Decree No. 442, is the primary law governing employment. The Constitution guarantees security of tenure, and an employee may be dismissed only for just or authorized causes and after due process.

Probationary employment shall not exceed six months from the date of hiring. An employee who is allowed to work after the probationary period becomes a regular employee. Regular employees enjoy security of tenure.

Just causes for termination under Article 297 include serious misconduct, willful disobedience of lawful orders, gross and habitual neglect of duties, fraud or willful breach of trust, commission of a crime against the employer, and other analogous causes. Authorized causes under Article 298 include retrenchment, redundancy, closure or cessation of business, and disease.

Due process in dismissal requires two notices: a notice to explain and a notice of termination, plus a hearing or an opportunity to be heard.

The minimum wage is set by regional wage boards. Overtime work on an ordinary day is paid an additional twenty-five percent of the hourly rate. Night shift differential is an additional ten percent of the regular wage for work between 10:00 p.m. and 6:00 a.m. The 13th month pay is required by Presidential Decree No. 851.

Service incentive leave grants five days of paid leave after one year of service. The Expanded Maternity Leave Law, Republic Act No. 11210, grants 105 days of maternity leave. Paternity leave under Republic Act No. 8187 grants seven days for the first four deliveries.

The Anti-Sexual Harassment Act of 1995 is Republic Act No. 7877. The Safe Spaces Act is Republic Act No. 11313. The Labor Code protects the right to self-organization, collective bargaining, and peaceful concerted activities. The Department of Labor and Employment enforces labor laws, and the National Labor Relations Commission has jurisdiction over termination disputes.`;

const OB_TEXT = `Organizational Behavior Essentials

Organizational behavior is the study of how individuals and groups act within organizations. Motivation is the set of forces that initiate, direct, and sustain behavior.

Abraham Maslow proposed a hierarchy of needs from physiological needs to self-actualization. Frederick Herzberg's two-factor theory distinguishes hygiene factors, which prevent dissatisfaction, from motivators, which create satisfaction. Douglas McGregor described Theory X, a pessimistic view of workers, and Theory Y, a participative view. Victor Vroom's expectancy theory states that motivation depends on expectancy, instrumentality, and valence. John Stacey Adams's equity theory focuses on perceived fairness of input-outcome ratios. Edwin Locke's goal-setting theory holds that specific and challenging goals improve performance.

Leadership is the ability to influence a group toward the achievement of goals. Transformational leadership inspires followers through idealized influence, inspirational motivation, intellectual stimulation, and individualized consideration. Transactional leadership relies on contingent rewards and management by exception. Situational leadership, developed by Hersey and Blanchard, adapts style to follower readiness. The Ohio State studies identified initiating structure and consideration as leadership behaviors.

A group develops through five stages: forming, storming, norming, performing, and adjourning, as described by Bruce Tuckman. Groupthink, a term coined by Irving Janis, is the tendency of cohesive groups to suppress dissent in the interest of harmony. Social loafing is the tendency for individuals to exert less effort in a group than when working alone.

Conflict can be task conflict, relationship conflict, or process conflict. The Thomas-Kilmann model identifies five conflict-handling styles: competing, collaborating, compromising, avoiding, and accommodating.

Organizational culture is the shared values and assumptions that guide behavior. Edgar Schein described three levels of culture: artifacts, espoused values, and basic assumptions. Geert Hofstede identified dimensions of national culture including power distance, individualism-collectivism, masculinity-femininity, uncertainty avoidance, long-term orientation, and indulgence-restraint. Kurt Lewin described change as unfreezing, changing, and refreezing.`;

export const SEED_SUBJECTS: Subject[] = [
  subject(
    'sub_personality',
    'Theories of Personality',
    '🧠',
    '#38bdf8',
    'Freud to Rogers — the theorists, their models, and the ideas examiners love to ask about.'
  ),
  subject(
    'sub_assessment',
    'Psychological Assessment',
    '📊',
    '#0ea5e9',
    'Reliability, validity, norms, item analysis, and the tests that show up on the boards.'
  ),
  subject(
    'sub_abnormal',
    'Abnormal Psychology',
    '🧩',
    '#818cf8',
    'DSM-5-TR criteria, clusters, and the difference between similar-looking disorders.'
  ),
  subject(
    'sub_counseling',
    'Counseling and Psychotherapy',
    '💬',
    '#22d3ee',
    'Approaches, therapeutic skills, ethics, and research for the counseling board coverage.'
  ),
  subject(
    'sub_dev',
    'Developmental Psychology',
    '🌱',
    '#34d399',
    'Lifespan development, stage theories, and developmental milestones.'
  ),
  subject(
    'sub_io',
    'Industrial / Organizational Psychology',
    '🏢',
    '#2dd4bf',
    'Workplace behavior, organization theory, HRD, teams, and change.'
  ),
  subject(
    'sub_hrm',
    'Human Resource Management',
    '👥',
    '#14b8a6',
    'The full HR lifecycle — from job analysis to engagement metrics.'
  ),
  subject(
    'sub_labor',
    'Labor & Employment Law',
    '⚖️',
    '#f59e0b',
    'Philippine Labor Code essentials: due process, termination, leave, and pay rules.'
  ),
  subject(
    'sub_ob',
    'Organizational Behavior',
    '🧭',
    '#a78bfa',
    'Motivation, leadership, teams, culture, and change — the CHRA favorites.'
  ),
];

export const SEED_SOURCES: SourceDoc[] = [
  source('src_personality', 'sub_personality', 'Personality Theory Essentials', 'SkyPrep Notes', PERSONALITY_TEXT),
  source('src_assessment', 'sub_assessment', 'Psychological Assessment Essentials', 'SkyPrep Notes', ASSESSMENT_TEXT),
  source('src_abnormal', 'sub_abnormal', 'Abnormal Psychology Essentials', 'SkyPrep Notes', ABNORMAL_TEXT),
  source('src_hrm', 'sub_hrm', 'Human Resource Management Essentials', 'SkyPrep Notes', HRM_TEXT),
  source('src_labor', 'sub_labor', 'Philippine Labor and Employment Law Essentials', 'SkyPrep Notes', LABOR_TEXT),
  source('src_ob', 'sub_ob', 'Organizational Behavior Essentials', 'SkyPrep Notes', OB_TEXT),
];

export const SEED_QUESTIONS: Question[] = [
  // Theories of Personality
  question(
    'q_pers_1', 'sub_personality', 'src_personality',
    'Which structure of personality operates on the pleasure principle and demands immediate gratification?',
    'The id', ['The ego', 'The superego', 'The persona'], 0,
    'Freud described the id as the primitive, unconscious part of personality that seeks immediate gratification. The ego follows the reality principle, while the superego represents internalized morals.',
    'The id operates on the pleasure principle and demands immediate gratification.',
    ['id', 'Freud'], 'easy', 'Sigmund Freud'
  ),
  question(
    'q_pers_2', 'sub_personality', 'src_personality',
    'Who introduced the collective unconscious and the concept of archetypes?',
    'Carl Jung', ['Alfred Adler', 'Sigmund Freud', 'Karen Horney'], 0,
    'Jung founded analytical psychology and proposed that the collective unconscious contains universal patterns he called archetypes, including the persona, shadow, anima, animus, and self.',
    'Carl Jung founded analytical psychology and introduced the collective unconscious, a shared reservoir of ancestral memories.',
    ['collective unconscious', 'Jung'], 'easy', 'Carl Jung'
  ),
  question(
    'q_pers_3', 'sub_personality', 'src_personality',
    'According to Erikson, which psychosocial stage occurs during adolescence?',
    'Identity versus role confusion', ['Trust versus mistrust', 'Intimacy versus isolation', 'Industry versus inferiority'], 0,
    'Erikson’s fifth stage is identity versus role confusion, which occurs in adolescence. Trust versus mistrust is the first stage in infancy, and intimacy versus isolation follows in young adulthood.',
    'The fifth stage, identity versus role confusion, occurs during adolescence.',
    ['Erikson', 'psychosocial stages'], 'medium', 'Erik Erikson'
  ),
  question(
    'q_pers_4', 'sub_personality', 'src_personality',
    'What did Carl Rogers call the innate drive to maintain and enhance the self?',
    'The actualizing tendency', ['The reality principle', 'Social interest', 'The self-system'], 0,
    'Rogers believed people are driven by an actualizing tendency — an innate motivation to maintain and enhance the self. This is central to person-centered therapy.',
    'He believed in the actualizing tendency, the innate drive to maintain and enhance the self.',
    ['Rogers', 'actualizing tendency'], 'medium', 'Carl Rogers'
  ),
  question(
    'q_pers_5', 'sub_personality', 'src_personality',
    'Which theorist used factor analysis to identify sixteen source traits and published the 16PF?',
    'Raymond Cattell', ['Gordon Allport', 'Hans Eysenck', 'Abraham Maslow'], 0,
    'Cattell applied factor analysis to trait data and produced the 16PF. Eysenck proposed the three-factor PEN model, and Allport described cardinal, central, and secondary dispositions.',
    'Raymond Cattell used factor analysis to identify sixteen source traits, published as the 16PF.',
    ['16PF', 'Cattell', 'traits'], 'medium', 'Raymond Cattell'
  ),

  // Psychological Assessment
  question(
    'q_assess_1', 'sub_assessment', 'src_assessment',
    'Which type of reliability measures agreement between two or more scorers?',
    'Inter-rater reliability', ['Test-retest reliability', 'Internal consistency', 'Split-half reliability'], 0,
    'Inter-rater reliability quantifies how consistently different scorers rate the same behavior. Test-retest examines stability over time, and internal consistency examines item homogeneity.',
    'Inter-rater reliability measures agreement between two or more scorers.',
    ['reliability'], 'easy'
  ),
  question(
    'q_assess_2', 'sub_assessment', 'src_assessment',
    'Which scale of measurement has equal units but no true zero point?',
    'Interval scale', ['Nominal scale', 'Ordinal scale', 'Ratio scale'], 0,
    'Interval scales have equal distances between points but no absolute zero (for example, temperature in Celsius). Ratio scales have equal units and a true zero.',
    'Interval scales have equal units but no true zero, and ratio scales have a true zero point.',
    ['scales of measurement'], 'medium'
  ),
  question(
    'q_assess_3', 'sub_assessment', 'src_assessment',
    'Which of the following is a projective personality test?',
    'The Rorschach Inkblot Test', ['The MMPI-2', 'The WAIS', 'The NEO-PI-R'], 0,
    'The Rorschach and the TAT are projective measures that use ambiguous stimuli. The MMPI-2 and NEO-PI-R are self-report inventories, and the WAIS is an intelligence test.',
    'The Rorschach Inkblot Test and the Thematic Apperception Test (TAT) are projective measures.',
    ['projective tests'], 'easy'
  ),
  question(
    'q_assess_4', 'sub_assessment', 'src_assessment',
    'Which type of validity forecasts a future outcome?',
    'Predictive validity', ['Content validity', 'Concurrent validity', 'Face validity'], 0,
    'Predictive validity is a form of criterion validity in which test scores forecast a later outcome, such as board exam performance. Concurrent validity compares scores with a criterion measured at the same time.',
    'Concurrent validity uses a criterion measured at the same time, while predictive validity forecasts a future outcome.',
    ['validity'], 'medium'
  ),
  question(
    'q_assess_5', 'sub_assessment', 'src_assessment',
    'A percentile rank of 85 means that the examinee scored —',
    'at or above 85% of the norm group', ['85 points out of 100', '15% above the mean', 'one standard deviation above the mean'], 0,
    'A percentile rank expresses the percentage of the norm group scoring at or below a given score. It is not a percentage of correct answers and is not the same as a standard score.',
    'A percentile rank indicates the percentage of examinees scoring at or below a given score.',
    ['norms', 'percentile'], 'medium'
  ),

  // Abnormal Psychology
  question(
    'q_abn_1', 'sub_abnormal', 'src_abnormal',
    'Which cluster of personality disorders includes antisocial, borderline, histrionic, and narcissistic disorders?',
    'Cluster B', ['Cluster A', 'Cluster C', 'Cluster D'], 0,
    'Cluster B is the dramatic or erratic cluster and includes antisocial, borderline, histrionic, and narcissistic personality disorders. Cluster A is odd or eccentric; Cluster C is anxious or fearful.',
    'Cluster B includes antisocial, borderline, histrionic, and narcissistic personality disorders and is described as dramatic or erratic.',
    ['personality disorders', 'clusters'], 'easy'
  ),
  question(
    'q_abn_2', 'sub_abnormal', 'src_abnormal',
    'Which of the following is a negative symptom of schizophrenia?',
    'Flat affect', ['Hallucinations', 'Delusions', 'Disorganized speech'], 0,
    'Negative symptoms involve a loss or reduction of normal functioning, such as flat affect, alogia, and avolition. Hallucinations and delusions are positive symptoms; disorganized speech is a disorganized symptom.',
    'Negative symptoms include flat affect, alogia, and avolition.',
    ['schizophrenia'], 'medium'
  ),
  question(
    'q_abn_3', 'sub_abnormal', 'src_abnormal',
    'How long must depressive symptoms persist for a diagnosis of major depressive disorder?',
    'At least two weeks', ['At least two days', 'At least one month', 'At least two years'], 0,
    'A major depressive episode requires depressed mood or loss of interest for at least two weeks, plus additional symptoms. Persistent depressive disorder, by contrast, lasts at least two years.',
    'Major depressive disorder requires depressed mood or loss of interest for at least two weeks.',
    ['mood disorders'], 'easy'
  ),
  question(
    'q_abn_4', 'sub_abnormal', 'src_abnormal',
    'Which disorder involves binge eating followed by inappropriate compensatory behaviors?',
    'Bulimia nervosa', ['Anorexia nervosa', 'Binge eating disorder', 'Avoidant restrictive food intake disorder'], 0,
    'Bulimia nervosa is characterized by recurrent binge eating followed by compensatory behaviors such as purging. Binge eating disorder involves binges without regular compensatory behavior.',
    'Bulimia nervosa involves binge eating followed by inappropriate compensatory behaviors.',
    ['eating disorders'], 'easy'
  ),
  question(
    'q_abn_5', 'sub_abnormal', 'src_abnormal',
    'Which diagnostic manual is published by the American Psychiatric Association?',
    'DSM-5-TR', ['ICD-11', 'DSM-IV-PC', 'ICD-10-CM'], 0,
    'The Diagnostic and Statistical Manual of Mental Disorders, now DSM-5-TR, is published by the American Psychiatric Association. The ICD is published by the World Health Organization.',
    'The DSM-5-TR is the diagnostic manual published by the American Psychiatric Association.',
    ['DSM'], 'easy'
  ),

  // Human Resource Management
  question(
    'q_hrm_1', 'sub_hrm', 'src_hrm',
    'Which document lists the knowledge, skills, and abilities required for a job?',
    'Job specification', ['Job description', 'Job evaluation', 'Job rotation'], 0,
    'Job analysis produces a job description (duties and responsibilities) and a job specification (the KSAOs required). Job evaluation, by contrast, determines the relative worth of jobs.',
    'Job analysis produces two key documents: the job description, which lists duties and responsibilities, and the job specification, which lists the knowledge, skills, and abilities required.',
    ['job analysis'], 'easy'
  ),
  question(
    'q_hrm_2', 'sub_hrm', 'src_hrm',
    'Which appraisal method collects performance feedback from supervisors, peers, subordinates, and customers?',
    '360-degree feedback', ['Graphic rating scale', 'Critical incident technique', 'Management by objectives'], 0,
    '360-degree feedback gathers input from multiple sources around the employee. MBO focuses on goal attainment, while critical incident techniques record specific effective and ineffective behaviors.',
    'Common methods include graphic rating scales, behaviorally anchored rating scales (BARS), critical incident techniques, management by objectives (MBO), and 360-degree feedback.',
    ['performance appraisal'], 'easy'
  ),
  question(
    'q_hrm_3', 'sub_hrm', 'src_hrm',
    'Which HR metric measures the rate at which employees leave and are replaced?',
    'Turnover rate', ['Absenteeism rate', 'Time to fill', 'Cost per hire'], 0,
    'Turnover rate tracks separations relative to the workforce. Time to fill measures recruiting speed, and cost per hire measures recruiting expense.',
    'Human resource metrics include turnover rate, absenteeism rate, time to fill, cost per hire, and training return on investment.',
    ['HR metrics'], 'easy'
  ),
  question(
    'q_hrm_4', 'sub_hrm', 'src_hrm',
    'A compa-ratio compares an employee’s pay to —',
    'the midpoint of the pay range', ['the minimum wage', 'the average pay of the industry', 'the employee’s previous salary'], 0,
    'A compa-ratio is calculated by dividing actual pay by the midpoint of the pay grade. A ratio below 1.0 indicates pay below midpoint; above 1.0 indicates pay above midpoint.',
    'A compa-ratio compares an employee\'s pay to the midpoint of the pay range.',
    ['compensation'], 'medium'
  ),
  question(
    'q_hrm_5', 'sub_hrm', 'src_hrm',
    'Which level of training needs analysis examines the organization’s strategy, resources, and climate?',
    'Organizational analysis', ['Task analysis', 'Person analysis', 'Instructional analysis'], 0,
    'Training needs analysis has three levels: organizational analysis (strategy and environment), task analysis (job requirements), and person analysis (individual gaps).',
    'Training needs analysis identifies gaps at three levels: organizational analysis, task analysis, and person analysis.',
    ['training'], 'medium'
  ),

  // Labor & Employment Law
  question(
    'q_labor_1', 'sub_labor', 'src_labor',
    'Under the Labor Code, probationary employment shall not exceed —',
    'six months', ['three months', 'one year', 'two years'], 0,
    'Probationary employment may not exceed six months from the date of hiring. An employee allowed to work beyond the probationary period becomes a regular employee.',
    'Probationary employment shall not exceed six months from the date of hiring.',
    ['probationary employment'], 'easy'
  ),
  question(
    'q_labor_2', 'sub_labor', 'src_labor',
    'How many days of maternity leave does the Expanded Maternity Leave Law (RA 11210) grant?',
    '105 days', ['60 days', '90 days', '120 days'], 0,
    'RA 11210 grants 105 days of paid maternity leave, with an option to extend for 30 days without pay. Solo mothers may receive an additional 15 days.',
    'The Expanded Maternity Leave Law, Republic Act No. 11210, grants 105 days of maternity leave.',
    ['maternity leave', 'RA 11210'], 'medium'
  ),
  question(
    'q_labor_3', 'sub_labor', 'src_labor',
    'Which of the following is an authorized cause for termination under Article 298?',
    'Redundancy', ['Serious misconduct', 'Willful disobedience', 'Gross and habitual neglect'], 0,
    'Authorized causes include retrenchment, redundancy, closure or cessation of business, and disease. Serious misconduct, willful disobedience, and gross neglect are just causes under Article 297.',
    'Authorized causes under Article 298 include retrenchment, redundancy, closure or cessation of business, and disease.',
    ['termination', 'authorized causes'], 'medium'
  ),
  question(
    'q_labor_4', 'sub_labor', 'src_labor',
    'What is the night shift differential for work between 10:00 p.m. and 6:00 a.m.?',
    'An additional 10% of the regular wage', ['An additional 25% of the regular wage', 'An additional 30% of the regular wage', 'An additional 50% of the regular wage'], 0,
    'The Labor Code requires a night shift differential of not less than 10% of the employee’s regular wage for each hour worked between 10 p.m. and 6 a.m. The 25% premium applies to overtime on an ordinary day.',
    'Night shift differential is an additional ten percent of the regular wage for work between 10:00 p.m. and 6:00 a.m.',
    ['night shift differential'], 'medium'
  ),
  question(
    'q_labor_5', 'sub_labor', 'src_labor',
    'Which agency has jurisdiction over termination disputes?',
    'The National Labor Relations Commission (NLRC)', ['The Department of Labor and Employment (DOLE)', 'The Civil Service Commission (CSC)', 'The Securities and Exchange Commission (SEC)'], 0,
    'The NLRC has jurisdiction over termination disputes and other labor cases after compulsory arbitration. DOLE enforces labor laws and issues compliance orders, but adjudication of dismissal cases belongs to the NLRC.',
    'The Department of Labor and Employment enforces labor laws, and the National Labor Relations Commission has jurisdiction over termination disputes.',
    ['NLRC', 'jurisdiction'], 'medium'
  ),
  question(
    'q_labor_6', 'sub_labor', 'src_labor',
    'How many written notices are required to observe due process in dismissal?',
    'Two — a notice to explain and a notice of termination', ['One — a notice of termination', 'Three — a notice to explain, a hearing notice, and a termination notice', 'None, if the employee is probationary'], 0,
    'Due process requires two notices: a notice to explain the charges and a notice of termination stating the reasons. The employee must also be given a hearing or an opportunity to be heard.',
    'Due process in dismissal requires two notices: a notice to explain and a notice of termination, plus a hearing or an opportunity to be heard.',
    ['due process'], 'medium'
  ),

  // Organizational Behavior
  question(
    'q_ob_1', 'sub_ob', 'src_ob',
    'In Herzberg’s two-factor theory, which factors create satisfaction?',
    'Motivators', ['Hygiene factors', 'Extrinsic rewards', 'Maintenance factors'], 0,
    'Herzberg separated hygiene factors (which prevent dissatisfaction, such as pay and working conditions) from motivators (which create satisfaction, such as achievement and growth).',
    'Frederick Herzberg\'s two-factor theory distinguishes hygiene factors, which prevent dissatisfaction, from motivators, which create satisfaction.',
    ['Herzberg', 'motivation'], 'easy'
  ),
  question(
    'q_ob_2', 'sub_ob', 'src_ob',
    'Who coined the term groupthink?',
    'Irving Janis', ['Bruce Tuckman', 'Kurt Lewin', 'Edgar Schein'], 0,
    'Irving Janis introduced groupthink to describe how cohesive groups suppress dissent in the interest of harmony. Tuckman described group development stages; Lewin described change; Schein described levels of culture.',
    'Groupthink, a term coined by Irving Janis, is the tendency of cohesive groups to suppress dissent in the interest of harmony.',
    ['groupthink', 'Janis'], 'easy', 'Irving Janis'
  ),
  question(
    'q_ob_3', 'sub_ob', 'src_ob',
    'Which leadership style inspires followers through idealized influence, inspirational motivation, intellectual stimulation, and individualized consideration?',
    'Transformational leadership', ['Transactional leadership', 'Situational leadership', 'Autocratic leadership'], 0,
    'The four I’s describe transformational leadership. Transactional leadership instead relies on contingent rewards and management by exception.',
    'Transformational leadership inspires followers through idealized influence, inspirational motivation, intellectual stimulation, and individualized consideration.',
    ['leadership'], 'easy'
  ),
  question(
    'q_ob_4', 'sub_ob', 'src_ob',
    'Which sequence lists Tuckman’s stages of group development in order?',
    'Forming, storming, norming, performing, adjourning', ['Forming, norming, storming, performing, adjourning', 'Storming, forming, norming, performing, adjourning', 'Forming, storming, performing, norming, adjourning'], 0,
    'Tuckman’s model moves from forming to storming, then norming, performing, and finally adjourning.',
    'A group develops through five stages: forming, storming, norming, performing, and adjourning, as described by Bruce Tuckman.',
    ['group development', 'Tuckman'], 'medium', 'Bruce Tuckman'
  ),
  question(
    'q_ob_5', 'sub_ob', 'src_ob',
    'Which conflict-handling style seeks a win-win outcome by addressing both parties’ concerns?',
    'Collaborating', ['Competing', 'Avoiding', 'Accommodating'], 0,
    'In the Thomas-Kilmann model, collaborating is assertive and cooperative and aims for a mutually beneficial solution. Competing is assertive but uncooperative; accommodating is cooperative but unassertive.',
    'The Thomas-Kilmann model identifies five conflict-handling styles: competing, collaborating, compromising, avoiding, and accommodating.',
    ['conflict'], 'medium'
  ),
  question(
    'q_ob_6', 'sub_ob', 'src_ob',
    'Which of the following lists Schein’s three levels of organizational culture?',
    'Artifacts, espoused values, basic assumptions', ['Power, role, task culture', 'Symbols, stories, rituals', 'Forming, norming, performing'], 0,
    'Schein’s levels move from visible artifacts, to espoused values, to deep basic assumptions. Handy’s typology (power, role, task, person) is a different framework.',
    'Edgar Schein described three levels of culture: artifacts, espoused values, and basic assumptions.',

    ['culture', 'Schein'], 'medium', 'Edgar Schein'
  ),

  // Practical application items
  applicationQuestion(
    'q_app_pers', 'sub_personality', 'src_personality',
    'A student wants to go out with friends but has an exam tomorrow. They feel an urge to leave immediately, then weigh the consequences and decide to study for two hours before meeting them. Which Freudian structure is mediating?',
    'The ego', ['The id', 'The superego', 'The collective unconscious'], 0,
    'The ego operates on the reality principle. It delays immediate gratification from the id while considering the superego’s standards and the demands of reality.',
    'The ego operates on the reality principle and mediates between the id and the superego.',
    ['id', 'ego', 'superego'], 'medium', 'Sigmund Freud'
  ),
  applicationQuestion(
    'q_app_assess', 'sub_assessment', 'src_assessment',
    'A clinic gives the same test to a client twice, two weeks apart, and checks whether the scores are stable. Which psychometric property is being examined?',
    'Test-retest reliability', ['Internal consistency', 'Content validity', 'Predictive validity'], 0,
    'Test-retest reliability examines the stability of scores over time. Internal consistency concerns agreement among items, while validity concerns whether the test measures the intended construct.',
    'Test-retest reliability examines stability over time.',
    ['reliability', 'test-retest'], 'medium'
  ),
  applicationQuestion(
    'q_app_abnormal', 'sub_abnormal', 'src_abnormal',
    'A client reports unwanted intrusive thoughts about contamination and repeatedly washes their hands to reduce the anxiety. Which diagnosis best fits this pattern?',
    'Obsessive-compulsive disorder', ['Generalized anxiety disorder', 'Panic disorder', 'Social anxiety disorder'], 0,
    'Obsessions are intrusive and unwanted thoughts, while compulsions are repetitive behaviors performed to reduce distress. That pattern is characteristic of OCD.',
    'Obsessive-compulsive disorder involves obsessions, which are intrusive and unwanted thoughts, and compulsions, which are repetitive behaviors performed to reduce distress.',
    ['OCD', 'obsessions', 'compulsions'], 'medium'
  ),
  applicationQuestion(
    'q_app_hrm', 'sub_hrm', 'src_hrm',
    'An HR officer writes a document listing the knowledge, skills, and abilities required for a vacant accountant position. What document is this?',
    'A job specification', ['A job description', 'A job analysis', 'A performance appraisal'], 0,
    'Job analysis produces a job description, which lists duties and responsibilities, and a job specification, which lists the knowledge, skills, and abilities required.',
    'Job analysis produces two key documents: the job description, which lists duties and responsibilities, and the job specification, which lists the knowledge, skills, and abilities required.',
    ['job analysis', 'job specification'], 'medium'
  ),
  applicationQuestion(
    'q_app_labor', 'sub_labor', 'src_labor',
    'An employee is terminated without a notice to explain and without a hearing. What is the main procedural problem?',
    'The employer did not give the required notices and an opportunity to be heard', ['Nothing — probationary employees have no due process rights', 'The employer should have filed a criminal case first', 'The employee needed to resign before termination'], 0,
    'Due process in dismissal requires two notices — a notice to explain and a notice of termination — plus a hearing or an opportunity to be heard.',
    'Due process in dismissal requires two notices: a notice to explain and a notice of termination, plus a hearing or an opportunity to be heard.',
    ['due process', 'termination'], 'medium'
  ),
  applicationQuestion(
    'q_app_ob', 'sub_ob', 'src_ob',
    'A cohesive team ignores a member’s warning about a flawed plan and makes the decision anyway to preserve harmony. Which phenomenon is this?',
    'Groupthink', ['Social loafing', 'Group polarization', 'Task conflict'], 0,
    'Groupthink is the tendency of cohesive groups to suppress dissent in the interest of harmony, which can produce poor decisions.',
    'Groupthink, a term coined by Irving Janis, is the tendency of cohesive groups to suppress dissent in the interest of harmony.',
    ['groupthink', 'decision making'], 'medium', 'Irving Janis'
  ),
];

export function createSeedState(): AppState {
  const sources = SEED_SOURCES.map((s) => ({
    ...s,
    generatedCount: SEED_QUESTIONS.filter((q) => q.sourceId === s.id).length,
  }));
  return {
    version: 6,
    profile: {
      name: '',
      examName: 'Psychology Board Exam & CHRA',
      examDate: null,
      dailyGoal: 20,
      passingScore: 75,
      onboarded: false,
      guideSeen: false,
      createdAt: new Date().toISOString(),
    },
    settings: {
      accent: 'sky',
      theme: 'light',
      background: 'clouds',
      defaultSecondsPerQuestion: 60,
      sound: false,
      aiProvider: SUPABASE_READY ? 'skyprep' : 'webllm',
      aiApiKey: '',
      aiModel: SUPABASE_READY ? DEFAULT_GEMINI_MODEL : WEBLLM_MODELS[0],
      aiModels: SUPABASE_READY ? [...GEMINI_MODELS] : [...WEBLLM_MODELS],
      aiBaseUrl: '',
      aiConnected: SUPABASE_READY,
      useAiForQuestions: true,
      messenger: {
        enabled: false,
        pinHash: '',
        pinSalt: '',
        relayUrl: '',
        relayToken: '',
        alerts: [],
        notificationSound: true,
        autoOpen: true,
      },
    },
    subjects: SEED_SUBJECTS.map((s) => ({ ...s })),
    sources,
    questions: SEED_QUESTIONS.map((q) => ({ ...q })),
    attempts: [],
    progress: {},
    bookmarks: [],
    activity: {},
    verseFavorites: [],
    verseNotes: {},
    bibleMarks: {},
    devotionLog: {},
    devotionResponses: {},
    aiDevotions: {},
    aiConversations: [],
    activeAiConversationId: null,
    videos: [] as VideoItem[],
  };
}

export interface SubjectPreset {
  name: string;
  icon: string;
  color: string;
  description: string;
  group: string;
}

export const SUBJECT_CATALOG: SubjectPreset[] = [
  { name: 'Theories of Personality', icon: 'brain', color: '#38bdf8', description: 'Theorists, models, and personality psychology.', group: 'Psychology' },
  { name: 'Psychological Assessment', icon: 'chart', color: '#0ea5e9', description: 'Reliability, validity, norms, and tests.', group: 'Psychology' },
  { name: 'Abnormal Psychology', icon: 'puzzle', color: '#818cf8', description: 'DSM-5-TR criteria, disorders, and clusters.', group: 'Psychology' },
  { name: 'Counseling and Psychotherapy', icon: 'message', color: '#22d3ee', description: 'Approaches, therapeutic skills, ethics, and research.', group: 'Psychology' },
  { name: 'General Psychology', icon: 'heart', color: '#60a5fa', description: 'Biopsychology, learning, cognition, and development.', group: 'Psychology' },
  { name: 'Developmental Psychology', icon: 'sprout', color: '#34d399', description: 'Lifespan development and stage theories.', group: 'Psychology' },
  { name: 'Industrial / Organizational Psychology', icon: 'briefcase', color: '#2dd4bf', description: 'Workplace behavior, testing, and HR psychology.', group: 'Psychology' },
  { name: 'Human Resource Management', icon: 'users', color: '#14b8a6', description: 'The full HR lifecycle and core functions.', group: 'CHRA' },
  { name: 'Labor & Employment Law', icon: 'scale', color: '#f59e0b', description: 'Philippine Labor Code and employment rules.', group: 'CHRA' },
  { name: 'Organizational Behavior', icon: 'compass', color: '#a78bfa', description: 'Motivation, leadership, teams, and culture.', group: 'CHRA' },
  { name: 'Recruitment & Selection', icon: 'search', color: '#22d3ee', description: 'Sourcing, interviewing, and selection tools.', group: 'CHRA' },
  { name: 'Training & Development', icon: 'graduation', color: '#4ade80', description: 'Needs analysis, learning design, and evaluation.', group: 'CHRA' },
  { name: 'Compensation & Benefits', icon: 'banknote', color: '#fbbf24', description: 'Pay structures, job evaluation, and incentives.', group: 'CHRA' },
  { name: 'HR Metrics & Analytics', icon: 'trend', color: '#38bdf8', description: 'Turnover, engagement, and workforce data.', group: 'CHRA' },
  { name: 'Mathematics', icon: 'calculator', color: '#0ea5e9', description: 'Algebra, geometry, statistics, and problem solving.', group: 'General' },
  { name: 'English', icon: 'book', color: '#60a5fa', description: 'Grammar, vocabulary, and reading comprehension.', group: 'General' },
  { name: 'Science', icon: 'flask', color: '#34d399', description: 'Biology, chemistry, physics, and earth science.', group: 'General' },
  { name: 'General Education', icon: 'globe', color: '#fbbf24', description: 'A broad review across disciplines.', group: 'General' },
  { name: 'Professional Education', icon: 'pen', color: '#f472b6', description: 'Teaching principles, methods, and assessment.', group: 'General' },
];

export const SUBJECT_COLORS = [
  '#38bdf8', '#0ea5e9', '#60a5fa', '#818cf8', '#a78bfa', '#2dd4bf',
  '#34d399', '#fbbf24', '#fb923c', '#f472b6', '#f43f5e', '#94a3b8',
];

export const SUBJECT_ICONS = ['brain', 'chart', 'puzzle', 'users', 'scale', 'compass', 'book', 'calculator', 'flask', 'globe', 'graduation', 'banknote', 'trend', 'heart', 'target', 'clock'];
